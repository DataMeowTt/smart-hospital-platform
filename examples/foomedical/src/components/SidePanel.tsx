// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { JSX } from 'react';
import HospitalImage from '../img/side-hospital.png';
import classes from './SidePanel.module.css';

const heartbeat = 'h60 l10 -14 l10 14 h16 l8 10 l14 -60 l16 74 l10 -24 h16 l12 -16 l12 16 h16';

/**
 * Fills the space to the right of the content on wide screens.
 * @returns The panel.
 */
export function SidePanel(): JSX.Element {
  return (
    <aside className={classes.panel}>
      <div className={classes.scene}>
        <img src={HospitalImage} alt="" />
      </div>
      <a href="tel:115" className={classes.emergency}>
        <svg viewBox="0 0 400 90" aria-hidden>
          <path d={`M0 62 ${heartbeat} ${heartbeat}`} pathLength={100} />
        </svg>
        <span>Trường hợp khẩn cấp</span>
        <span className={classes.phone}>Gọi 115</span>
      </a>
    </aside>
  );
}
