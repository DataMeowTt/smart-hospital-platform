// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Title } from '@mantine/core';
import type { Icon } from '@tabler/icons-react';
import type { JSX, ReactNode } from 'react';
import classes from './PageBanner.module.css';

export interface PageBannerProps {
  readonly icon: Icon;
  readonly title?: string;
  readonly description?: string;
  readonly children?: ReactNode;
}

export function PageBanner({ icon: BannerIcon, title, description, children }: PageBannerProps): JSX.Element {
  return (
    <div className={classes.banner}>
      <div className={classes.text}>
        <Title className={classes.title}>{title}</Title>
        {description && <p className={classes.description}>{description}</p>}
        {children && <div className={classes.actions}>{children}</div>}
      </div>
      <div className={classes.icon} aria-hidden>
        <BannerIcon size="55%" stroke={1.2} />
      </div>
    </div>
  );
}
