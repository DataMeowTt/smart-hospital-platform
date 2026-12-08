// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { ClientStorage, MedplumClient, MemoryStorage } from '@medplum/core';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import process from 'node:process';

assert.equal(process.env.OBS_DEMO_OPENAI_FIXTURE, 'true', 'Run through compose.acceptance.yaml on the isolated stack');
const port = process.env.MEDPLUM_PORT ?? '8103';
const baseUrl = 'http://127.0.0.1:' + port + '/';
const email = process.env.MEDPLUM_DEFAULT_SUPER_ADMIN_EMAIL;
const password = process.env.MEDPLUM_DEFAULT_SUPER_ADMIN_PASSWORD;
assert(email && password, 'The demo administrator has not been configured');

async function login(projectId) {
  const storage = new ClientStorage(new MemoryStorage());
  const client = new MedplumClient({ baseUrl, storage });
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  let response = await client.startLogin({
    email,
    password,
    projectId,
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
  });
  if (!response.code) {
    const matchingMembership = response.memberships?.find((membership) =>
      projectId
        ? membership.project?.reference === 'Project/' + projectId
        : membership.project?.display === 'Super Admin'
    );
    assert(matchingMembership?.id, 'No membership for the isolated project');
    response = await client.post('auth/profile', { login: response.login, profile: matchingMembership.id });
  }
  assert(response.code, 'Authentication did not issue a code');
  storage.setString('codeVerifier', verifier);
  await client.processCode(response.code);
  return client;
}

async function stream(client, model) {
  const response = await client.wrappedFetch(client.fhirUrl('$ai').toString(), {
    method: 'POST',
    headers: { Accept: 'text/event-stream', 'Content-Type': 'application/fhir+json' },
    body: JSON.stringify({
      resourceType: 'Parameters',
      parameter: [
        { name: 'api', valueCode: 'chat' },
        { name: 'model', valueString: model },
        { name: 'messages', valueString: JSON.stringify([{ role: 'user', content: 'OBS_ACCEPTANCE_PRIVATE_MARKER' }]) },
      ],
    }),
  });
  assert.equal(response.status, 200, model + ' should return HTTP 200 for SSE');
  assert(response.headers.get('content-type')?.includes('text/event-stream'), 'Expected an SSE response');
  const frames = (await response.text())
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice('data: '.length));
  assert.equal(frames.pop(), '[DONE]', 'The response did not finish the stream');
  return frames.map((frame) => JSON.parse(frame));
}

const superAdmin = await login();
assert((await superAdmin.get('auth/me')).project.superAdmin, 'The demo instance needs its local Super Admin profile');
const name = 'Observability acceptance ' + randomUUID();
const project = await superAdmin.post(superAdmin.fhirUrl('Project', '$init'), { name, ownerEmail: email });
assert(project.id && !project.superAdmin, 'Expected a separate synthetic project');
await superAdmin.patchResource('Project', project.id, [
  { op: 'add', path: '/features', value: ['ai'] },
  { op: 'add', path: '/secret', value: [{ name: 'OPENAI_API_KEY', valueString: 'observability-fixture-not-a-key' }] },
]);
const client = await login(project.id);
assert.equal((await client.get('auth/me')).project.id, project.id, 'Unexpected project context');
const success = await stream(client, 'observability-fixture-success');
assert(
  success.some((frame) => frame.content === 'Synthetic answer'),
  'The successful stream had no expected content'
);
assert(!success.some((frame) => frame.error), 'The successful stream reported an error');
const limited = await stream(client, 'observability-fixture-429');
assert(
  limited.some((frame) => typeof frame.error === 'string' && frame.error.includes('429')),
  'Expected the in-band 429 error'
);
assert(!limited.some((frame) => frame.content), 'A rate-limited stream should not produce content');
console.log('AI streams verified on the isolated Medplum API: success and 429 after HTTP 200');
