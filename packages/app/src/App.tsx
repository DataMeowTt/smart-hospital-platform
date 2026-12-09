// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { ActionIcon, Indicator } from '@mantine/core';
import type { MedplumClient } from '@medplum/core';
import { MEDPLUM_VERSION } from '@medplum/core';
import type { NavbarLink, NavbarMenu } from '@medplum/react';
import { AppShell, Loading, Logo, ScrollToTop, useMedplum, useMedplumNavigate } from '@medplum/react';
import {
  IconArrowsExchange,
  IconBell,
  IconCalendarEvent,
  IconChartBar,
  IconClipboardCheck,
  IconClock,
  IconFileSpreadsheet,
  IconHistory,
  IconHome,
  IconId,
  IconLock,
  IconPill,
  IconReportMedical,
  IconStethoscope,
  IconUserCheck,
  IconUsers,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Suspense } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ACTIVITY_LOG_PATH } from './admin/ActivityLogPage';
import { CANCEL_REASONS_PATH } from './admin/CancelReasonsPage';
import { REFERRAL_REPORT_PATH } from './admin/ReferralReportPage';
import { VISIT_REPORT_PATH } from './admin/VisitReportPage';
import {
  PENDING_REQUESTS,
  PRIMARY_DOCTOR_REQUESTS_PATH,
  usePrimaryDoctorNotifications,
  usePrimaryDoctorRequests,
} from './admin/primaryDoctorRequests';
import { AppRoutes } from './AppRoutes';

import './App.css';

export function App(): JSX.Element {
  const medplum = useMedplum();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useMedplumNavigate();
  const doctorRequests = usePrimaryDoctorRequests(PENDING_REQUESTS);
  usePrimaryDoctorNotifications(doctorRequests);

  if (medplum.isLoading()) {
    return <Loading />;
  }

  return (
    <AppShell
      logo={<Logo size={24} />}
      pathname={location.pathname}
      searchParams={searchParams}
      version={MEDPLUM_VERSION}
      menus={getMenus(medplum, doctorRequests?.length)}
      notifications={
        doctorRequests && (
          <Indicator label={doctorRequests.length} size={18} color="red" disabled={doctorRequests.length === 0}>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="lg"
              aria-label="Yêu cầu đổi bác sĩ chính"
              onClick={() => navigate(PRIMARY_DOCTOR_REQUESTS_PATH)}
            >
              <IconBell />
            </ActionIcon>
          </Indicator>
        )
      }
      resourceTypeSearchDisabled
    >
      <ScrollToTop />
      <Suspense fallback={<Loading />}>
        <AppRoutes />
      </Suspense>
    </AppShell>
  );
}

// In the link, so the column also appears for admins who already have a saved list layout
const PRESCRIPTION_FIELDS = 'id,_lastUpdated,subject,medication[x],requester,status';

function getMenus(medplum: MedplumClient, doctorRequestCount: number | undefined): NavbarMenu[] {
  const people: NavbarLink[] = [
    { label: 'Bệnh nhân', href: '/Patient', icon: <IconUsers /> },
    { label: 'Bác sĩ', href: '/Practitioner', icon: <IconStethoscope /> },
  ];
  if (doctorRequestCount !== undefined) {
    people.push({
      label: 'Yêu cầu đổi bác sĩ',
      href: PRIMARY_DOCTOR_REQUESTS_PATH,
      icon: <IconUserCheck />,
      count: doctorRequestCount,
      alert: doctorRequestCount > 0,
    });
  }

  const system: NavbarLink[] = [{ label: 'Bảo mật', href: '/security', icon: <IconLock /> }];
  // Accounts created by a super admin would join the Super Admin project, not the hospital's project
  if (medplum.getProjectMembership()?.admin && !medplum.getProject()?.superAdmin) {
    system.unshift({ label: 'Tài khoản', href: '/admin/users', icon: <IconId /> });
  }

  return [
    { links: [{ label: 'Trang chủ', href: '/', icon: <IconHome /> }] },
    { title: 'Quản lý', links: people },
    {
      title: 'Khám chữa bệnh',
      links: [
        { label: 'Lịch hẹn', href: '/Appointment', icon: <IconCalendarEvent /> },
        { label: 'Lý do hủy lịch', href: CANCEL_REASONS_PATH, icon: <IconChartBar /> },
        { label: 'Lịch làm việc', href: '/Schedule', icon: <IconClock /> },
        { label: 'Công việc', href: '/Task', icon: <IconClipboardCheck /> },
        { label: 'Kết quả xét nghiệm', href: '/DiagnosticReport', icon: <IconReportMedical /> },
        { label: 'Đơn thuốc', href: `/MedicationRequest?_fields=${PRESCRIPTION_FIELDS}`, icon: <IconPill /> },
      ],
    },
    {
      title: 'Báo cáo',
      links: [
        { label: 'Báo cáo lượt khám', href: VISIT_REPORT_PATH, icon: <IconFileSpreadsheet /> },
        { label: 'Giới thiệu bác sĩ', href: REFERRAL_REPORT_PATH, icon: <IconArrowsExchange /> },
        { label: 'Nhật ký thao tác', href: ACTIVITY_LOG_PATH, icon: <IconHistory /> },
      ],
    },
    { title: 'Hệ thống', links: system },
  ];
}
