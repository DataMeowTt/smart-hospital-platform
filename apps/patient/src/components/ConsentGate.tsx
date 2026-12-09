// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Button, Container, Stack, Text, Title } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { Document, useMedplum } from '@medplum/react';
import type { JSX, ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { ConsentStatus, ConsentTermsResponse } from '../utils/consent';
import { getConsentTerms, isGranted, loadConsentStatus, saveConsent } from '../utils/consent';
import { ConsentForm } from './ConsentForm';
import { Loading } from './Loading';

type GateState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ask'; readonly terms: ConsentTermsResponse }
  | { readonly kind: 'granted' };

/**
 * Shows the app only once the signed-in patient has agreed to the processing of their data for care.
 * This covers accounts created before consent was asked, sign-ups through Google, and choices
 * made on the sign-up page that could not be recorded.
 * @param props - The component props.
 * @param props.children - The app.
 * @returns The app, or the consent form.
 */
export function ConsentGate(props: { readonly children: ReactNode }): JSX.Element {
  const medplum = useMedplum();
  const isPatient = medplum.getProfile()?.resourceType === 'Patient';
  const [state, setState] = useState<GateState>({ kind: 'loading' });

  const load = useCallback(async (): Promise<GateState> => {
    try {
      const status: ConsentStatus = await loadConsentStatus(medplum);
      if (isGranted(status, 'treatment')) {
        return { kind: 'granted' };
      }
      return { kind: 'ask', terms: await getConsentTerms(medplum) };
    } catch (err) {
      return { kind: 'error', message: normalizeErrorString(err) };
    }
  }, [medplum]);

  useEffect(() => {
    if (isPatient) {
      load().then(setState).catch(console.error);
    }
  }, [isPatient, load]);

  // Staff accounts are not asked: consent is about the patient's own data
  if (!isPatient || state.kind === 'granted') {
    return <>{props.children}</>;
  }
  if (state.kind === 'loading') {
    return <Loading />;
  }
  if (state.kind === 'error') {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" title="Không kiểm tra được lựa chọn đồng ý của bạn">
          <Stack gap="sm">
            <Text size="sm">{state.message}</Text>
            <Button
              size="xs"
              w="fit-content"
              onClick={() => {
                setState({ kind: 'loading' });
                load().then(setState).catch(console.error);
              }}
            >
              Thử lại
            </Button>
          </Stack>
        </Alert>
      </Container>
    );
  }
  return (
    <Container size="sm" py="xl">
      <Document px="xl" py="xl" bdrs="md">
        <Stack gap="md">
          <Title order={2}>Đồng ý xử lý dữ liệu</Title>
          <Text size="sm">
            Trước khi tiếp tục, vui lòng cho biết bạn đồng ý với những mục nào. Hồ sơ sức khỏe là dữ liệu cá nhân nhạy
            cảm và chỉ được xử lý khi bạn đồng ý.
          </Text>
          <ConsentForm
            terms={state.terms}
            submitLabel="Xác nhận và tiếp tục"
            onSubmit={async (choices) => {
              const status = await saveConsent(medplum, state.terms.version, choices);
              setState(isGranted(status, 'treatment') ? { kind: 'granted' } : { kind: 'loading' });
            }}
          />
        </Stack>
      </Document>
    </Container>
  );
}
