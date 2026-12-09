// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { formatDateTime, getReferenceString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react';
import { IconClipboardText, IconPencil } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoSection } from '../../components/InfoSection';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';
import { QUESTIONNAIRE_REQUEST } from '../../utils/questionnaireRequest';

export function Responses(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const profile = useMedplumProfile() as Patient;
  const responses = medplum
    .searchResources('QuestionnaireResponse', `source=${getReferenceString(profile)}&_sort=-authored`)
    .read();
  const pending = medplum
    .searchResources(
      'Task',
      `patient=${getReferenceString(profile)}&code=${QUESTIONNAIRE_REQUEST}&status=requested&_sort=-_lastUpdated`
    )
    .read();

  return (
    <Box p="xl">
      <PageBanner
        icon={IconClipboardText}
        title="Phiếu đã trả lời"
        description="Xem lại những câu trả lời bạn đã gửi cho đội ngũ y tế."
      />
      {pending.length > 0 && (
        <InfoSection title="Phiếu bác sĩ gửi, cần trả lời">
          <InfoList empty="">
            {pending.map((task) => (
              <InfoButton
                key={task.id}
                icon={IconPencil}
                title={task.description}
                description={`${task.requester?.display ?? 'Bác sĩ'} gửi lúc ${formatDateTime(task.authoredOn)}`}
                onClick={() => navigate(`./request/${task.id}`)?.catch(console.error)}
              />
            ))}
          </InfoList>
        </InfoSection>
      )}
      <InfoList empty="Chưa có phiếu nào">
        {responses.map((resp) => (
          <InfoButton
            key={resp.id}
            icon={IconClipboardText}
            title={formatDateTime(resp.authored)}
            description={[resp.basedOn?.[0]?.display, `${resp.item?.length ?? 0} mục`].filter(Boolean).join(' · ')}
            onClick={() => navigate(`./${resp.id}`)?.catch(console.error)}
          />
        ))}
      </InfoList>
    </Box>
  );
}
