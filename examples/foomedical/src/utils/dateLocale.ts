// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/**
 * Writes dates the Vietnamese way (day/month/year) whatever the browser language is.
 * This changes the default on Date itself because the Medplum components do not accept a locale.
 * Calls that name a locale are not affected.
 */
export function setVietnameseDates(): void {
  for (const method of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const original = Date.prototype[method];
    // eslint-disable-next-line no-extend-native
    Date.prototype[method] = function (locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
      const unspecified = locales === undefined || (Array.isArray(locales) && locales.length === 0);
      return original.call(this, unspecified ? 'vi-VN' : locales, options);
    };
  }
}
