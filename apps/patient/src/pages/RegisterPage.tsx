// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Title } from '@mantine/core';
import { RegisterForm } from '@medplum/react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';

export function RegisterPage(): JSX.Element {
  const navigate = useNavigate();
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
        <Title order={1} fz={28} w="100%" mb="xl">
          Tạo tài khoản
        </Title>
      </RegisterForm>
    </AuthLayout>
  );
}
