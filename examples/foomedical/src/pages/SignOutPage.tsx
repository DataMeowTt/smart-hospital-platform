// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { useMedplum } from '@medplum/react';
import { useEffect } from 'react';
import { keepPreferences } from '../utils/preferences';

export function SignOutPage(): null {
  const medplum = useMedplum();

  useEffect(() => {
    const restorePreferences = keepPreferences();
    medplum
      .signOut()
      .then(() => {
        restorePreferences();
        window.location.href = '/';
      })
      .catch(console.error);
  }, [medplum]);

  return null;
}
