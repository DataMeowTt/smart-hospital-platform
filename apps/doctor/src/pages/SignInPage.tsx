// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Title } from '@mantine/core';
import { Logo, SignInForm } from '@medplum/react';
import type { JSX } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { WRONG_ACCOUNT_PARAM } from '../utils/account';

export function SignInPage(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  return (
    <AuthLayout>
      <SignInForm
        // Configure according to your settings
        googleClientId={import.meta.env.GOOGLE_CLIENT_ID}
        clientId={import.meta.env.MEDPLUM_CLIENT_ID}
        onSuccess={() => navigate('/')?.catch(console.error)}
        onRegister={
          import.meta.env.MEDPLUM_REGISTER_ENABLED === 'true'
            ? () => navigate('/register')?.catch(console.error)
            : undefined
        }
        projectId={searchParams.get('project') || undefined}
        login={searchParams.get('login') || undefined}
      >
        <Logo size={32} />
        <Title order={3} py="lg">
          Sign in to Provider
        </Title>
        {searchParams.has(WRONG_ACCOUNT_PARAM) && (
          <Alert color="red" w="100%" mb="lg" title="Tài khoản không dành cho trang bác sĩ">
            Trang này chỉ dành cho bác sĩ. Bệnh nhân vui lòng đăng nhập ở trang dành cho bệnh nhân.
          </Alert>
        )}
      </SignInForm>
    </AuthLayout>
  );
}
