// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Title } from '@mantine/core';
import { SignInForm } from '@medplum/react';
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
        projectId={import.meta.env.MEDPLUM_PROJECT_ID}
        googleClientId={import.meta.env.GOOGLE_CLIENT_ID}
        clientId={import.meta.env.MEDPLUM_CLIENT_ID}
        onSuccess={() => navigate('/')?.catch(console.error)}
      >
        <Title order={1} fz={28} w="100%" mb="xl">
          Đăng nhập
        </Title>
        {searchParams.has(WRONG_ACCOUNT_PARAM) && (
          <Alert color="red" w="100%" mb="lg" title="Tài khoản không dành cho trang bệnh nhân">
            Trang này chỉ dành cho bệnh nhân. Bác sĩ và nhân viên vui lòng đăng nhập ở trang dành cho bác sĩ.
          </Alert>
        )}
      </SignInForm>
    </AuthLayout>
  );
}
