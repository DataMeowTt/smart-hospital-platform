// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Text } from '@mantine/core';
import { Children } from 'react';
import type { JSX, ReactNode } from 'react';
import classes from './InfoButton.module.css';

export interface InfoListProps {
  /** Shown when there are no children. */
  readonly empty: string;
  readonly children: ReactNode;
}

export function InfoList({ empty, children }: InfoListProps): JSX.Element {
  if (Children.count(children) === 0) {
    return <Text className={classes.empty}>{empty}</Text>;
  }
  return <div className={classes.list}>{children}</div>;
}
