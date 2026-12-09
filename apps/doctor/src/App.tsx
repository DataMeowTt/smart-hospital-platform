// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { useDisclosure } from '@mantine/hooks';
import { getReferenceString } from '@medplum/core';
import { useDoseSpotNotifications } from '@medplum/dosespot-react';
import type { SpotlightLinkAction } from '@medplum/react';
import { AppShell, Loading, Logo, useMedplum, useMedplumProfile } from '@medplum/react';
import {
  IconBook2,
  IconClipboardCheck,
  IconClock,
  IconHome,
  IconMail,
  IconPill,
  IconReceipt2,
  IconUsers,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router';
import { hasScriptSureIdentifier } from './components/utils';
import { useDoseSpotAccess } from './hooks/useDoseSpotAccess';
import './index.css';
import { ScriptSurePracticeProvider } from './scriptsure/ScriptSurePractice';

import { EncountersPage } from './pages/encounter/EncountersPage';
import { HomePage } from './pages/home/HomePage';
import { DoseSpotFavoritesPage } from './pages/integrations/DoseSpotFavoritesPage';
import { DoseSpotNotificationsPage } from './pages/integrations/DoseSpotNotificationsPage';
import { ScriptSurePage } from './pages/integrations/ScriptSurePage';
import { MessagesPage } from './pages/messages/MessagesPage';
import { CommunicationTab } from './pages/patient/CommunicationTab';
import { CoveragePage } from './pages/patient/CoveragePage';
import { DocumentsPage } from './pages/patient/DocumentsPage';
import { DoseSpotTab } from './pages/patient/DoseSpotTab';
import { EditTab } from './pages/patient/EditTab';
import { ExportTab } from './pages/patient/ExportTab';
import { LabsPage } from './pages/patient/LabsPage';
import { MedicationsPage } from './pages/patient/MedicationsPage';
import { PatientPage } from './pages/patient/PatientPage';
import { PatientSearchPage } from './pages/patient/PatientSearchPage';
import { QuestionnairesTab } from './pages/patient/QuestionnairesTab';
import { ScriptSureTab } from './pages/patient/ScriptSureTab';
import { TasksTab } from './pages/patient/TasksTab';
import { TimelineTab } from './pages/patient/TimelineTab';
import { RegisterPage } from './pages/RegisterPage';
import { ResourceCreatePage } from './pages/resource/ResourceCreatePage';
import { ResourceDetailPage } from './pages/resource/ResourceDetailPage';
import { ResourceEditPage } from './pages/resource/ResourceEditPage';
import { ResourceHistoryPage } from './pages/resource/ResourceHistoryPage';
import { ResourcePage } from './pages/resource/ResourcePage';
import { ResourceSchedulingPage } from './pages/resource/ResourceSchedulingPage';
import { SchedulePage } from './pages/schedule/SchedulePage';
import { ScheduleSettingsPage } from './pages/schedule/ScheduleSettingsPage';
import { InternalSchedulingWorkspacePage } from './pages/scheduling/InternalSchedulingWorkspacePage';
import { SearchPage } from './pages/SearchPage';
import { BillingSetupPage } from './pages/settings/BillingSetupPage';
import { SignInPage } from './pages/SignInPage';
import { SmartHealthLinkImportModal } from './pages/smart/SmartHealthLinkImportModal';
import { SmartHealthLinkImportPage } from './pages/smart/SmartHealthLinkImportPage';
import { SmartLogo } from './pages/smart/SmartLogo';
import { SpacesPage } from './pages/spaces/SpacesPage';
import { TasksPage } from './pages/tasks/TasksPage';
import { WRONG_ACCOUNT_PARAM } from './utils/account';
import { getPrimaryDoctorTag } from './utils/primary-doctor';

export function App(): JSX.Element | null {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const doseSpotCount = useDoseSpotNotifications();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const project = medplum.getProject();
  const { hasAccess: hasDoseSpot } = useDoseSpotAccess();
  const membership = medplum.getProjectMembership();
  const hasScriptSure = hasScriptSureIdentifier(membership);
  const chatTag = getPrimaryDoctorTag(medplum);
  const chatTagFilter = chatTag ? `&_tag=${chatTag.system}|${chatTag.code}` : '';
  const hasBilling = project?.features?.includes('billing') ?? false;

  const [shlOpened, shlHandlers] = useDisclosure(false);

  // Actions with an `href` point at a `/new` route; the destination page opens its own modal from
  // the URL. `href` both routes the click and makes them real links, so they can be opened in a new
  // tab. Actions without one open a modal in place via `onClick`.
  const spotlightActions: SpotlightLinkAction[] = [
    {
      id: 'action-import-shl',
      label: 'Import from SMART Health Link or Card',
      leftSection: <SmartLogo size={16} color="var(--mantine-color-dimmed)" />,
      onClick: shlHandlers.open,
    },
    {
      id: 'action-new-message',
      href: '/Communication/new',
      label: 'New Message',
      leftSection: <IconMail size={16} color="var(--mantine-color-dimmed)" />,
    },
    {
      id: 'action-new-task',
      href: '/Task/new',
      label: 'New Task',
      leftSection: <IconClipboardCheck size={16} color="var(--mantine-color-dimmed)" />,
    },
  ];

  const taskOwnerFilter = profile && !medplum.isProjectAdmin() ? `owner=${getReferenceString(profile)}&` : '';

  // Only doctors use this app: patients are signed out and sent to sign in again
  const wrongAccount = !!profile && profile.resourceType !== 'Practitioner';
  useEffect(() => {
    if (wrongAccount) {
      medplum
        .signOut()
        .then(() => navigate(`/signin?${WRONG_ACCOUNT_PARAM}=1`, { replace: true }))
        .catch(console.error);
    }
  }, [medplum, navigate, wrongAccount]);

  if (medplum.isLoading() || wrongAccount) {
    return null;
  }

  const appShellContent = (
    <AppShell
      logo={<Logo size={24} />}
      onLogoClick={() => navigate('/')?.catch(console.error)}
      pathname={location.pathname}
      searchParams={searchParams}
      layoutVersion="v2"
      showLayoutVersionToggle={false}
      menus={
        profile
          ? [
              { links: [{ icon: <IconHome />, label: 'Trang chủ', href: '/' }] },
              {
                title: 'Khám chữa bệnh',
                links: [
                  {
                    icon: <IconUsers />,
                    label: 'Bệnh nhân',
                    href: '/Patient?_count=20&_fields=name,email,gender&_sort=-_lastUpdated',
                  },
                  { icon: <IconClock />, label: 'Lịch làm việc', href: `/Calendar/Schedule` },
                  {
                    icon: <IconClipboardCheck />,
                    label: 'Công việc',
                    href: `/Task?${taskOwnerFilter}_sort=-_lastUpdated&status=requested,ready,received,accepted,in-progress,draft`,
                    notificationCount: {
                      resourceType: 'Task',
                      countCriteria: `${taskOwnerFilter}status=requested,ready,received,accepted,in-progress,draft&_summary=count`,
                      subscriptionCriteria: `Task?${taskOwnerFilter}status=requested,ready,received,accepted,in-progress,draft`,
                    },
                  },
                ],
              },
              {
                title: 'Trao đổi',
                links: [
                  {
                    icon: <IconMail />,
                    label: 'Tin nhắn',
                    href: `/Communication?status=in-progress`,
                    notificationCount: {
                      resourceType: 'Communication',
                      countCriteria: `status=in-progress&_has:Communication:part-of:_id:not=null&identifier:not=ai-message-topic${chatTagFilter}&_summary=count`,
                      subscriptionCriteria: `Communication?status=in-progress&_has:Communication:part-of:_id:not=null&identifier:not=ai-message-topic${chatTagFilter}`,
                    },
                  },
                  { icon: <IconBook2 />, label: 'Trợ lý AI', href: '/Spaces/Communication' },
                ],
              },
              ...(hasBilling || hasDoseSpot || hasScriptSure
                ? [
                    {
                      title: 'Tiện ích',
                      links: [
                        ...(hasBilling
                          ? [{ icon: <IconReceipt2 />, label: 'Cài đặt thanh toán', href: '/Settings/Billing' }]
                          : []),
                        ...(hasDoseSpot
                          ? [
                              {
                                icon: <IconPill />,
                                label: 'DoseSpot',
                                href: '/dosespot',
                                alert: true,
                                count: doseSpotCount ?? 0,
                              },
                            ]
                          : []),
                        ...(hasScriptSure
                          ? [
                              {
                                icon: <IconPill />,
                                label: 'ScriptSure',
                                href: '/scriptsure',
                              },
                            ]
                          : []),
                      ],
                    },
                  ]
                : []),
            ]
          : undefined
      }
      resourceTypeSearchDisabled={true}
      spotlightPatientsOnly={true}
      spotlightActions={spotlightActions}
    >
      <Suspense fallback={<Loading />}>
        <Routes>
          {profile ? (
            <>
              <Route path="/Spaces/Communication" element={<SpacesPage />}>
                <Route index element={<SpacesPage />} />
                <Route path=":topicId" element={<SpacesPage />} />
              </Route>
              <Route path="/" element={<HomePage />} />
              <Route path="/Patient/new" element={<ResourceCreatePage />} />
              <Route path="/Patient/:patientId" element={<PatientPage />}>
                <Route path="Encounter" element={<EncountersPage />} />
                <Route path="Encounter/:encounterId/Task?/:taskId?" element={<EncountersPage />} />
                <Route path="edit" element={<EditTab />} />
                <Route path="Communication" element={<CommunicationTab />} />
                <Route path="Communication/:messageId" element={<CommunicationTab />} />
                <Route path="Task" element={<TasksTab />} />
                <Route path="Task/new" element={<TasksTab />} />
                <Route path="Task/:taskId" element={<TasksTab />} />
                <Route path="Task/:taskId/new" element={<TasksTab />} />
                {hasDoseSpot && <Route path="dosespot" element={<DoseSpotTab />} />}
                {hasScriptSure && <Route path="scriptsure" element={<ScriptSureTab />} />}
                <Route path="timeline" element={<TimelineTab />} />
                <Route path="questionnaires" element={<QuestionnairesTab />} />
                <Route path="export" element={<ExportTab />} />
                <Route path="ServiceRequest" element={<LabsPage tab="open" />} />
                <Route path="ServiceRequest/:serviceRequestId" element={<LabsPage tab="open" />} />
                <Route path="DiagnosticReport" element={<LabsPage tab="completed" />} />
                <Route path="DiagnosticReport/:diagnosticReportId" element={<LabsPage tab="completed" />} />
                <Route path="MedicationRequest" element={<MedicationsPage />} />
                <Route path="MedicationRequest/:medicationRequestId" element={<MedicationsPage />} />
                <Route path="DocumentReference" element={<DocumentsPage />} />
                <Route path="DocumentReference/:documentId" element={<DocumentsPage />} />
                <Route path=":resourceType" element={<PatientSearchPage />} />
                <Route path="Coverage" element={<CoveragePage />} />
                <Route path="Coverage/:coverageId" element={<CoveragePage />} />
                <Route path="Coverage/:coverageId/CoverageEligibilityRequest/:requestId" element={<CoveragePage />} />
                <Route path=":resourceType/new" element={<ResourceCreatePage />} />
                <Route path=":resourceType/:id" element={<ResourcePage />}>
                  <Route path="" element={<ResourceDetailPage />} />
                  <Route path="edit" element={<ResourceEditPage />} />
                  <Route path="history" element={<ResourceHistoryPage />} />
                </Route>
                <Route path="" element={<TimelineTab />} />
              </Route>
              <Route path="/Communication" element={<MessagesPage />}>
                <Route index element={<MessagesPage />} />
                <Route path="new" element={<MessagesPage />} />
                <Route path=":messageId" element={<MessagesPage />} />
                <Route path=":messageId/new" element={<MessagesPage />} />
              </Route>
              <Route path="/Task" element={<TasksPage />} />
              <Route path="/Task/new" element={<TasksPage />} />
              <Route path="/Task/:taskId" element={<TasksPage />} />
              <Route path="/Task/:taskId/new" element={<TasksPage />} />
              <Route path="/Calendar/Schedule" element={<SchedulePage />} />
              <Route path="/Calendar/Schedule/:id" element={<SchedulePage />} />
              <Route path="/Calendar/Schedule/:id/settings" element={<ScheduleSettingsPage />} />
              {/* Internal-only test harness for `SchedulingWorkspace` — intentionally not in `menus` above */}
              <Route path="/internal-scheduling-workspace" element={<InternalSchedulingWorkspacePage />} />
              <Route path="/signin" element={<SignInPage />} />
              <Route path="/register" element={<RegisterPage />} />
              {hasDoseSpot && <Route path="/dosespot" element={<DoseSpotNotificationsPage />} />}
              {hasScriptSure && <Route path="/scriptsure" element={<ScriptSurePage />} />}
              {/* Must precede the /:resourceType catch-alls below */}
              {hasBilling && <Route path="/Settings/Billing/*" element={<BillingSetupPage />} />}
              <Route path="/smart-health-link" element={<SmartHealthLinkImportPage />} />
              <Route path="/:resourceType" element={<SearchPage />} />
              <Route path="/:resourceType/new" element={<ResourceCreatePage />} />
              <Route path="/:resourceType/:id" element={<ResourcePage />}>
                <Route path="" element={<ResourceDetailPage />} />
                <Route path="details" element={<ResourceDetailPage />} />
                <Route path="edit" element={<ResourceEditPage />} />
                <Route path="history" element={<ResourceHistoryPage />} />
                <Route path="scheduling" element={<ResourceSchedulingPage />} />
              </Route>
              {hasDoseSpot && <Route path="/integrations/dosespot" element={<DoseSpotFavoritesPage />} />}
            </>
          ) : (
            <>
              <Route path="/signin" element={<SignInPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="*" element={<Navigate to="/signin" replace />} />
            </>
          )}
        </Routes>
      </Suspense>
    </AppShell>
  );

  const content = (
    <>
      {appShellContent}
      <SmartHealthLinkImportModal opened={shlOpened} onClose={shlHandlers.close} />
    </>
  );

  return hasScriptSure ? <ScriptSurePracticeProvider>{content}</ScriptSurePracticeProvider> : content;
}
