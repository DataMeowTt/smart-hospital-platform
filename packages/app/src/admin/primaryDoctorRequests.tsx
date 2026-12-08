// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Anchor, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import type { MedplumClient } from '@medplum/core';
import type { Task } from '@medplum/fhirtypes';
import { useMedplum, useMedplumNavigate, useMedplumProfile } from '@medplum/react';
import { useEffect, useRef, useState } from 'react';

// Must match packages/server/src/primarydoctor/rules.ts
const REQUEST_CODE = 'https://foomedical.example.com/primary-doctor|change-request';
const PRIMARY_DOCTOR_SETTING = 'primaryDoctorRules';

const REFRESH_MS = 10_000;
const CHANGED_EVENT = 'primaryDoctorRequestsChanged';
const DISMISSED_KEY = 'dismissedPrimaryDoctorRequests';

export const PRIMARY_DOCTOR_REQUESTS_PATH = '/admin/primary-doctor-requests';
export const PENDING_REQUESTS = 'status=requested&_sort=authored-on&_count=1000';
export const DECIDED_REQUESTS = 'status=completed,rejected&_sort=-_lastUpdated&_count=20';

export function canDecidePrimaryDoctorRequests(medplum: MedplumClient): boolean {
  const project = medplum.getProject();
  return (
    !!project?.superAdmin ||
    (medplum.isProjectAdmin() && !!project?.setting?.some((s) => s.name === PRIMARY_DOCTOR_SETTING && s.valueBoolean))
  );
}

export async function decidePrimaryDoctorRequest(medplum: MedplumClient, id: string, accept: boolean): Promise<void> {
  try {
    await medplum.post(`primary-doctor/requests/${id}/decide`, { accept });
  } finally {
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }
}

/**
 * Loads change requests and keeps them up to date.
 * @param query - The status filter and sort order.
 * @returns The requests, or undefined until loaded or if the user is not an admin.
 */
export function usePrimaryDoctorRequests(query: string): Task[] | undefined {
  const medplum = useMedplum();
  const profileId = useMedplumProfile()?.id;
  const enabled = !!profileId && canDecidePrimaryDoctorRequests(medplum);
  const [requests, setRequests] = useState<Task[]>();

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let latest = 0;
    const load = (): void => {
      const current = ++latest;
      medplum
        .searchResources('Task', `code=${REQUEST_CODE}&${query}`, { cache: 'reload' })
        .then((result) => {
          if (current === latest) {
            setRequests(result);
          }
        })
        .catch(console.error);
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    window.addEventListener(CHANGED_EVENT, load);
    return () => {
      latest = -1;
      clearInterval(timer);
      window.removeEventListener(CHANGED_EVENT, load);
    };
  }, [medplum, enabled, query]);

  return enabled ? requests : undefined;
}

/**
 * Shows a yellow notification for each pending request. It stays until the admin closes it or the
 * request is decided.
 * @param requests - The pending requests, or undefined if not loaded.
 */
export function usePrimaryDoctorNotifications(requests: Task[] | undefined): void {
  const navigate = useMedplumNavigate();
  const shownIds = useRef(new Set<string>());

  useEffect(() => {
    if (!requests) {
      return;
    }
    const pendingIds = new Set(requests.map((r) => r.id as string));
    for (const id of shownIds.current) {
      if (!pendingIds.has(id)) {
        shownIds.current.delete(id);
        notifications.hide(id);
      }
    }

    const dismissedIds = getDismissedIds().filter((id) => pendingIds.has(id));
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissedIds));

    for (const request of requests) {
      const id = request.id as string;
      if (shownIds.current.has(id) || dismissedIds.includes(id)) {
        continue;
      }
      shownIds.current.add(id);
      notifications.show({
        id,
        position: 'top-right',
        autoClose: false,
        color: 'yellow.9',
        bg: 'yellow.4',
        title: 'Yêu cầu đổi bác sĩ chính',
        styles: { title: { color: 'black' }, description: { color: 'black' }, closeButton: { color: 'black' } },
        closeButtonProps: { 'aria-label': 'Đóng thông báo' },
        message: (
          <>
            <Text size="sm">
              {request.for?.display} muốn đổi sang {request.focus?.display}
            </Text>
            <Anchor
              component="button"
              size="sm"
              c="black"
              fw={700}
              onClick={() => navigate(PRIMARY_DOCTOR_REQUESTS_PATH)}
            >
              Xem yêu cầu
            </Anchor>
          </>
        ),
        onClose: () => localStorage.setItem(DISMISSED_KEY, JSON.stringify([...getDismissedIds(), id])),
      });
    }
  }, [requests, navigate]);
}

function getDismissedIds(): string[] {
  return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]');
}
