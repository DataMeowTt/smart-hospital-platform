// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { AppShell } from '@mantine/core';
import { ErrorBoundary, useMedplum } from '@medplum/react';
import { Suspense, useEffect } from 'react';
import type { JSX } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { Router } from './Router';
import { ConsentGate } from './components/ConsentGate';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Loading } from './components/Loading';
import { RegisterPage } from './pages/RegisterPage';
import { SignInPage } from './pages/SignInPage';
import { LandingPage } from './pages/landing';
import { WRONG_ACCOUNT_PARAM } from './utils/account';

export function App(): JSX.Element | null {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const profile = medplum.getProfile();
  // Only patients use this app: doctors and staff are signed out and sent to sign in again
  const wrongAccount = !!profile && profile.resourceType !== 'Patient';

  useEffect(() => {
    if (wrongAccount) {
      medplum
        .signOut()
        .then(() => navigate(`/signin?${WRONG_ACCOUNT_PARAM}=1`, { replace: true }))
        .catch(console.error);
    }
  }, [medplum, navigate, wrongAccount]);

  if (medplum.isLoading() || wrongAccount) {
    return null;
  }

  if (!profile) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="signin" element={<SignInPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    );
  }

  return (
    <AppShell header={{ height: 80 }}>
      <Header />
      <AppShell.Main>
        <ErrorBoundary>
          <Suspense fallback={<Loading />}>
            <ConsentGate>
              <Router />
            </ConsentGate>
          </Suspense>
        </ErrorBoundary>
      </AppShell.Main>
      <Footer />
    </AppShell>
  );
}
