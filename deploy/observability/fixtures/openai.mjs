// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import process from 'node:process';

assert.equal(process.env.OBS_DEMO_OPENAI_FIXTURE, 'true', 'This fixture requires the local acceptance override');

const fetchOriginal = globalThis.fetch;

globalThis.fetch = function observabilityFixture(input, init) {
  if (new Headers(init?.headers).get('authorization') !== 'Bearer observability-fixture-not-a-key') {
    return fetchOriginal(input, init);
  }

  // The dummy key can reach only these in-process responses, never a network endpoint.
  assert.equal(String(input), 'https://api.openai.com/v1/chat/completions');
  assert.equal(init?.method, 'POST');
  const { model, stream } = JSON.parse(init.body);
  assert.equal(stream, true);

  if (model === 'observability-fixture-429') {
    return Promise.resolve(Response.json({ error: { message: 'OBS_ACCEPTANCE_PRIVATE_MARKER' } }, { status: 429 }));
  }

  assert.equal(model, 'observability-fixture-success');
  const chunk = { choices: [{ index: 0, delta: { content: 'Synthetic answer' } }] };
  return Promise.resolve(
    new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
  );
};
