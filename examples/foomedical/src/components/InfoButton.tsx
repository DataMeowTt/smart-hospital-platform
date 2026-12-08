// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { UnstyledButton } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';
import { IconArrowRight } from '@tabler/icons-react';
import type { JSX, ReactNode } from 'react';
import classes from './InfoButton.module.css';

export interface InfoButtonProps {
  readonly icon: Icon;
  readonly title?: string;
  readonly description?: ReactNode;
  readonly badge?: ReactNode;
  readonly onClick?: () => void;
}

export function InfoButton({ icon: ButtonIcon, title, description, badge, onClick }: InfoButtonProps): JSX.Element {
  return (
    <UnstyledButton className={classes.button} onClick={onClick}>
      <span className={classes.icon}>
        <ButtonIcon size={26} stroke={1.6} />
      </span>
      <span className={classes.text}>
        <span className={classes.title}>{title}</span>
        <span className={classes.description}>{description}</span>
      </span>
      {badge}
      <IconArrowRight className={classes.arrow} size={24} stroke={1.8} />
    </UnstyledButton>
  );
}
