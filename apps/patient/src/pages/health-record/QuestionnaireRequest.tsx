// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box, Text } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { createReference, formatDateTime, getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Patient, QuestionnaireResponse, Task } from '@medplum/fhirtypes';
import { QuestionnaireForm, useMedplum, useMedplumProfile } from '@medplum/react';
import { IconClipboardText } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { InfoSection } from '../../components/InfoSection';
import { PageBanner } from '../../components/PageBanner';
import { getRequestQuestionnaire } from '../../utils/questionnaireRequest';

const RESPONSES_PATH = '/health-record/questionnaire-responses';

export function QuestionnaireRequest(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const profile = useMedplumProfile() as Patient;
  const { taskId } = useParams();
  const task = medplum.readResource('Task', taskId as string).read();
  const questionnaire = getRequestQuestionnaire(task);
  const [sending, setSending] = useState(false);

  if (!questionnaire || task.status !== 'requested') {
    return <Navigate to={RESPONSES_PATH} replace />;
  }

  async function submit(response: QuestionnaireResponse): Promise<void> {
    const saved = await medplum.createResource<QuestionnaireResponse>({
      ...response,
      questionnaire: undefined,
      status: 'completed',
      authored: new Date().toISOString(),
      subject: createReference(profile),
      source: createReference(profile),
      basedOn: [{ reference: getReferenceString(task), display: task.description }],
    });
    await medplum.updateResource<Task>({
      ...task,
      status: 'completed',
      output: [{ type: { text: 'Câu trả lời' }, valueReference: createReference(saved) }],
    });
    medplum.invalidateSearches('Task');
    medplum.invalidateSearches('QuestionnaireResponse');
  }

  return (
    <Box p="xl">
      <PageBanner
        icon={IconClipboardText}
        title={task.description ?? 'Phiếu hỏi'}
        description={`${task.requester?.display ?? 'Bác sĩ'} gửi lúc ${formatDateTime(task.authoredOn)}`}
      />
      <InfoSection>
        <Box p="lg">
          {sending && <Text c="dimmed">Đang gửi...</Text>}
          <QuestionnaireForm
            questionnaire={questionnaire}
            subject={createReference(profile)}
            submitButtonText="Gửi"
            onSubmit={(response) => {
              setSending(true);
              submit(response)
                .then(() => {
                  showNotification({ title: 'Thành công', message: 'Đã gửi câu trả lời cho bác sĩ' });
                  navigate(RESPONSES_PATH)?.catch(console.error);
                })
                .catch((err) => {
                  setSending(false);
                  showNotification({ color: 'red', title: 'Lỗi', message: normalizeErrorString(err) });
                });
            }}
          />
        </Box>
      </InfoSection>
    </Box>
  );
}
