// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Alert, Box, Button, Center, Loader, NavLink, ScrollArea, Stack, Text } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { Communication } from '@medplum/fhirtypes';
import { ResourceAvatar, ThreadChat, useMedplum } from '@medplum/react';
import { IconLock, IconMessageCircle } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { PageBanner } from '../components/PageBanner';
import { showErrorNotification } from '../utils/notifications';
import { CHAT_SEARCH, isActiveChat } from '../utils/primaryDoctor';
import classes from './MessagesPage.module.css';

const REFRESH_MS = 10_000;

/**
 * Patient-facing messaging page. Patients only write to their primary doctor; chats with previous
 * doctors are read-only.
 * @returns The messages page.
 */
export function MessagesPage(): JSX.Element {
  return (
    <div className={classes.container}>
      <PageBanner
        icon={IconMessageCircle}
        title="Tin nhắn"
        description="Trao đổi với bác sĩ của bạn. Trường hợp khẩn cấp, hãy gọi 115."
      />
      <div className={classes.inbox}>
        <Chats />
      </div>
    </div>
  );
}

function Chats(): JSX.Element {
  const medplum = useMedplum();
  const { messageId } = useParams();
  const [chats, setChats] = useState<Communication[]>();
  const [error, setError] = useState<unknown>();

  // The primary doctor can change while this page is open
  useEffect(() => {
    let active = true;
    const load = (): void => {
      medplum
        .searchResources('Communication', CHAT_SEARCH, { cache: 'reload' })
        .then((result) => {
          if (active) {
            setChats(result);
            setError(undefined);
          }
        })
        .catch((err) => active && setError(err));
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [medplum]);

  if (!chats) {
    return (
      <Center h="100%">
        {error ? (
          <Alert color="red" title="Không tải được tin nhắn">
            {normalizeErrorString(error)}
          </Alert>
        ) : (
          <Loader />
        )}
      </Center>
    );
  }

  const activeChats = chats.filter(isActiveChat);
  const oldChats = chats.filter((chat) => !isActiveChat(chat));
  const selected = chats.find((chat) => chat.id === messageId) ?? activeChats[0];

  return (
    <div className={classes.chats}>
      <ScrollArea className={classes.chatList}>
        <ChatLinks title="Bác sĩ chính" chats={activeChats} selected={selected} />
        <ChatLinks title="Hội thoại cũ" chats={oldChats} selected={selected} />
      </ScrollArea>
      {selected ? (
        <ChatDetail key={selected.id} chat={selected} />
      ) : (
        <Center flex={1} p="xl">
          <Stack align="center">
            <Text ta="center">Bạn cần chọn bác sĩ chính trước khi nhắn tin.</Text>
            <Button component={Link} to="/account/provider">
              Chọn bác sĩ chính
            </Button>
          </Stack>
        </Center>
      )}
    </div>
  );
}

interface ChatLinksProps {
  readonly title: string;
  readonly chats: Communication[];
  readonly selected: Communication | undefined;
}

function ChatLinks({ title, chats, selected }: ChatLinksProps): JSX.Element | null {
  if (chats.length === 0) {
    return null;
  }
  return (
    <Box mb="md">
      <Text size="sm" c="dimmed" fw={600} px="sm" mb={4}>
        {title}
      </Text>
      {chats.map((chat) => (
        <NavLink
          key={chat.id}
          component={Link}
          to={`/Communication/${chat.id}`}
          active={chat.id === selected?.id}
          label={getDoctor(chat)?.display ?? 'Bác sĩ'}
          description={chat.topic?.text}
          leftSection={<ResourceAvatar value={getDoctor(chat)} />}
          rightSection={isActiveChat(chat) ? undefined : <IconLock size={16} aria-label="Đã khóa" />}
        />
      ))}
    </Box>
  );
}

function ChatDetail({ chat }: { readonly chat: Communication }): JSX.Element {
  const medplum = useMedplum();
  const active = isActiveChat(chat);

  // Otherwise the doctor would not see new messages in their list of open chats
  function reopenChat(): void {
    if (chat.status !== 'in-progress') {
      medplum
        .patchResource('Communication', chat.id as string, [{ op: 'replace', path: '/status', value: 'in-progress' }])
        .catch(showErrorNotification);
    }
  }

  return (
    <div className={classes.chat}>
      {!active && (
        <Alert color="yellow" icon={<IconLock />} radius={0}>
          Hội thoại này đã khóa vì đây không còn là bác sĩ chính của bạn. Bạn vẫn có thể xem lại tin nhắn cũ.
        </Alert>
      )}
      <Box flex={1} mih={0}>
        <ThreadChat
          thread={chat}
          excludeHeader
          inputDisabled={!active}
          onMessageSent={reopenChat}
          onError={showErrorNotification}
        />
      </Box>
    </div>
  );
}

function getDoctor(chat: Communication): NonNullable<Communication['recipient']>[number] | undefined {
  return chat.recipient?.find((r) => r.reference?.startsWith('Practitioner/'));
}
