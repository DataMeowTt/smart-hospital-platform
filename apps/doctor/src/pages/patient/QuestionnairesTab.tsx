// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Checkbox,
  Collapse,
  Group,
  Modal,
  Select,
  Stack,
  TagsInput,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { formatDateTime, getReferenceString } from '@medplum/core';
import type { Patient, Practitioner, QuestionnaireResponse, Reference, Task } from '@medplum/fhirtypes';
import { Document, Loading, QuestionnaireResponseDisplay, useMedplum, useMedplumProfile } from '@medplum/react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { usePatient } from '../../hooks/usePatient';
import { showErrorNotification } from '../../utils/notifications';
import type { DraftQuestion, QuestionType } from '../../utils/questionnaire-request';
import {
  buildQuestionnaireRequest,
  getQuestionError,
  QUESTION_TYPES,
  QUESTIONNAIRE_REQUEST_CODE,
  QUESTIONNAIRE_REQUEST_SYSTEM,
} from '../../utils/questionnaire-request';

const EMPTY_QUESTION: DraftQuestion = { text: '', type: 'string', required: false, options: [] };

export function QuestionnairesTab(): JSX.Element {
  const medplum = useMedplum();
  const patient = usePatient();
  const [requests, setRequests] = useState<Task[]>();
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    if (!patient) {
      return;
    }
    medplum
      .searchResources('Task', {
        patient: getReferenceString(patient),
        code: `${QUESTIONNAIRE_REQUEST_SYSTEM}|${QUESTIONNAIRE_REQUEST_CODE}`,
        _sort: '-_lastUpdated',
        _count: '100',
      })
      .then((tasks) => setRequests(tasks))
      .catch(showErrorNotification);
  }, [medplum, patient]);

  useEffect(() => load(), [load]);

  if (!patient || !requests) {
    return <Loading />;
  }

  return (
    <Document>
      <Group justify="space-between" mb="md">
        <Title order={3}>Phiếu hỏi</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setCreating(true)}>
          Tạo phiếu hỏi
        </Button>
      </Group>
      {requests.length === 0 && <Text c="dimmed">Chưa gửi phiếu hỏi nào cho bệnh nhân này.</Text>}
      <Stack>
        {requests.map((task) => (
          <RequestCard key={task.id} task={task} />
        ))}
      </Stack>
      <CreateQuestionnaireModal
        opened={creating}
        patient={patient}
        onClose={() => setCreating(false)}
        onSent={() => {
          setCreating(false);
          load();
        }}
      />
    </Document>
  );
}

function RequestCard({ task }: { readonly task: Task }): JSX.Element {
  const [open, setOpen] = useState(false);
  const answered = task.status === 'completed';
  const response = task.output?.[0]?.valueReference as Reference<QuestionnaireResponse> | undefined;
  return (
    <Card withBorder radius="md" p="md">
      <Group justify="space-between" wrap="nowrap">
        <div>
          <Text fw={600}>{task.description}</Text>
          <Text size="sm" c="dimmed">
            Gửi lúc {formatDateTime(task.authoredOn)} ·{' '}
            {task.contained?.[0]?.resourceType === 'Questionnaire'
              ? `${task.contained[0].item?.length ?? 0} câu hỏi`
              : ''}
          </Text>
        </div>
        <Group gap="sm" wrap="nowrap">
          <Badge color={answered ? 'green' : 'yellow'} variant="light">
            {answered ? 'Đã trả lời' : 'Chờ trả lời'}
          </Badge>
          {answered && response && (
            <Button variant="subtle" size="xs" onClick={() => setOpen((o) => !o)}>
              {open ? 'Ẩn câu trả lời' : 'Xem câu trả lời'}
            </Button>
          )}
        </Group>
      </Group>
      {response && (
        <Collapse in={open}>
          {open && (
            <Stack mt="md">
              <QuestionnaireResponseDisplay questionnaireResponse={response} />
            </Stack>
          )}
        </Collapse>
      )}
    </Card>
  );
}

interface CreateQuestionnaireModalProps {
  readonly opened: boolean;
  readonly patient: Patient;
  readonly onClose: () => void;
  readonly onSent: () => void;
}

function CreateQuestionnaireModal({ opened, patient, onClose, onSent }: CreateQuestionnaireModalProps): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile() as Practitioner;
  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([{ ...EMPTY_QUESTION }]);
  const [showErrors, setShowErrors] = useState(false);
  const [sending, setSending] = useState(false);

  function update(index: number, change: Partial<DraftQuestion>): void {
    setQuestions((qs) => qs.map((q, i) => (i === index ? { ...q, ...change } : q)));
  }

  function reset(): void {
    setTitle('');
    setQuestions([{ ...EMPTY_QUESTION }]);
    setShowErrors(false);
  }

  function send(): void {
    if (!title.trim() || questions.some((q) => getQuestionError(q))) {
      setShowErrors(true);
      return;
    }
    setSending(true);
    medplum
      .createResource(buildQuestionnaireRequest(title.trim(), questions, patient, profile))
      .then(() => {
        showNotification({ color: 'green', message: 'Đã gửi phiếu hỏi cho bệnh nhân' });
        reset();
        onSent();
      })
      .catch(showErrorNotification)
      .finally(() => setSending(false));
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Tạo phiếu hỏi" size="lg">
      <Stack>
        <TextInput
          label="Tên phiếu"
          placeholder="Ví dụ: Theo dõi sau khám"
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          error={showErrors && !title.trim() ? 'Nhập tên phiếu' : undefined}
          required
        />
        {questions.map((q, index) => (
          <Card key={index} withBorder radius="md" p="sm">
            <Stack gap="xs">
              <Group justify="space-between">
                <Text fw={600} size="sm">
                  Câu {index + 1}
                </Text>
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label={`Xóa câu ${index + 1}`}
                  disabled={questions.length === 1}
                  onClick={() => setQuestions((qs) => qs.filter((_, i) => i !== index))}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Group>
              <TextInput
                placeholder="Nội dung câu hỏi"
                aria-label={`Nội dung câu ${index + 1}`}
                value={q.text}
                onChange={(e) => update(index, { text: e.currentTarget.value })}
                error={showErrors ? getQuestionError(q) : undefined}
              />
              <Group grow align="flex-start">
                <Select
                  aria-label={`Kiểu trả lời câu ${index + 1}`}
                  data={QUESTION_TYPES}
                  value={q.type}
                  allowDeselect={false}
                  onChange={(value) => update(index, { type: (value ?? 'string') as QuestionType })}
                />
                <Checkbox
                  mt={8}
                  label="Bắt buộc trả lời"
                  checked={q.required}
                  onChange={(e) => update(index, { required: e.currentTarget.checked })}
                />
              </Group>
              {q.type === 'choice' && (
                <TagsInput
                  placeholder="Gõ đáp án rồi nhấn Enter"
                  aria-label={`Đáp án câu ${index + 1}`}
                  value={q.options}
                  onChange={(options) => update(index, { options })}
                />
              )}
            </Stack>
          </Card>
        ))}
        <Button
          variant="light"
          leftSection={<IconPlus size={16} />}
          onClick={() => setQuestions((qs) => [...qs, { ...EMPTY_QUESTION }])}
        >
          Thêm câu hỏi
        </Button>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={send} loading={sending}>
            Gửi cho bệnh nhân
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
