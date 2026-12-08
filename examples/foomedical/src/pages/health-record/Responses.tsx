// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Box } from '@mantine/core';
import { formatDateTime, getReferenceString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react';
import { IconClipboardText } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useNavigate } from 'react-router';
import { InfoButton } from '../../components/InfoButton';
import { InfoList } from '../../components/InfoList';
import { PageBanner } from '../../components/PageBanner';

export function Responses(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const profile = useMedplumProfile() as Patient;
  const responses = medplum
    .searchResources('QuestionnaireResponse', `source=${getReferenceString(profile)}&_sort=-authored`)
    .read();

  return (
    <Box p="xl">
      <PageBanner
        icon={IconClipboardText}
        title="Phiếu đã trả lời"
        description="Xem lại những câu trả lời bạn đã gửi cho đội ngũ y tế."
      />
      <InfoList empty="Chưa có phiếu nào">
        {responses.map((resp) => (
          <InfoButton
            key={resp.id}
            icon={IconClipboardText}
            title={formatDateTime(resp.authored)}
            description={`${resp.item?.length ?? 0} mục`}
            onClick={() => navigate(`./${resp.id}`)?.catch(console.error)}
          />
        ))}
      </InfoList>
    </Box>
  );
}
