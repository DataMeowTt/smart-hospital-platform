// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Anchor, Loader, Stack, Text, Title } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { Document, RegisterForm, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { ConsentForm } from '../components/ConsentForm';
import type { ConsentTermsResponse } from '../utils/consent';
import { getConsentTerms, setPendingConsent } from '../utils/consent';

export function RegisterPage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [terms, setTerms] = useState<ConsentTermsResponse>();
  const [loadError, setLoadError] = useState<string>();
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    getConsentTerms(medplum)
      .then(setTerms)
      .catch((err) => setLoadError(normalizeErrorString(err)));
  }, [medplum]);

  if (!agreed) {
    return (
      <AuthLayout>
        <Document width={560} px="xl" py="xl" bdrs="md">
          <Stack gap="md">
            <div>
              <Text size="sm" c="dimmed">
                Bước 1/2
              </Text>
              <Title order={1} fz={28}>
                Đồng ý xử lý dữ liệu
              </Title>
            </div>
            <Text size="sm">
              Hồ sơ sức khỏe là dữ liệu cá nhân nhạy cảm. Vui lòng đọc và chọn từng mục trước khi tạo tài khoản.
            </Text>
            {loadError && <Alert color="red">Không tải được điều khoản: {loadError}</Alert>}
            {!terms && !loadError && <Loader size="sm" />}
            {terms && (
              <ConsentForm
                terms={terms}
                submitLabel="Tiếp tục tạo tài khoản"
                onSubmit={(choices) => {
                  // Recorded as soon as the new account is signed in (see ConsentGate)
                  setPendingConsent(terms.version, choices);
                  setAgreed(true);
                }}
              />
            )}
            <Text size="sm" ta="center">
              Đã có tài khoản?{' '}
              <Anchor component="button" type="button" onClick={() => navigate('/signin')?.catch(console.error)}>
                Đăng nhập
              </Anchor>
            </Text>
          </Stack>
        </Document>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <RegisterForm
        type="patient"
        projectId={import.meta.env.MEDPLUM_PROJECT_ID}
        googleClientId={import.meta.env.GOOGLE_CLIENT_ID}
        clientId={import.meta.env.MEDPLUM_CLIENT_ID}
        recaptchaSiteKey={import.meta.env.RECAPTCHA_SITE_KEY}
        onSuccess={() => navigate('/')?.catch(console.error)}
        onSignIn={() => navigate('/signin')?.catch(console.error)}
      >
        <Text size="sm" c="dimmed" w="100%">
          Bước 2/2
        </Text>
        <Title order={1} fz={28} w="100%" mb="xl">
          Tạo tài khoản
        </Title>
      </RegisterForm>
    </AuthLayout>
  );
}
