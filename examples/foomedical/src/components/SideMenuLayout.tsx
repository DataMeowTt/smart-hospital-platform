// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { JSX, ReactNode } from 'react';
import type { SideMenuProps } from './SideMenu';
import { SideMenu } from './SideMenu';
import { SidePanel } from './SidePanel';
import classes from './SideMenuLayout.module.css';

export interface SideMenuLayoutProps {
  readonly sideMenu: SideMenuProps;
  readonly children: ReactNode;
}

export function SideMenuLayout(props: SideMenuLayoutProps): JSX.Element {
  return (
    <div className={classes.layout}>
      <div className={classes.sidebar}>
        <SideMenu {...props.sideMenu} />
      </div>
      <div className={classes.content}>{props.children}</div>
      <SidePanel />
    </div>
  );
}
