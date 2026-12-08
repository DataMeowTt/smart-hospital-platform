// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Text, Title } from '@mantine/core';
import type { JSX, ReactNode } from 'react';
import classes from './AuthLayout.module.css';

/**
 * Background and introduction for the sign in and register forms. Matches the home page.
 * @param props - The React props.
 * @param props.children - The form.
 * @returns The page.
 */
export function AuthLayout(props: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className={classes.page}>
      <div className={classes.intro}>
        <Title className={classes.title}>Quản lý khám chữa bệnh ở cùng một nơi</Title>
        <Text className={classes.text}>
          Trang làm việc dành cho nhân viên y tế: từ tiếp nhận, đặt lịch, khám bệnh đến theo dõi sau khám.
        </Text>
      </div>
      <div className={classes.form}>{props.children}</div>
    </div>
  );
}
