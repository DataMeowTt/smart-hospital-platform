// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import type { JSX, ReactNode } from 'react';
import classes from './AuthLayout.module.css';
import { Logo } from './Logo';

export interface AuthLayoutProps {
  readonly children: ReactNode;
}

export function AuthLayout(props: AuthLayoutProps): JSX.Element {
  return (
    <main className={classes.page}>
      <div className={classes.form}>
        <Box mb={40}>
          <Logo width={200} />
        </Box>
        {props.children}
      </div>
    </main>
  );
}
