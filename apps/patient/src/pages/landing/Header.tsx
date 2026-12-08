// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { AppShell, Burger, Button, Container, Drawer, Group, Stack, UnstyledButton } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { Logo } from '../../components/Logo';
import classes from './Header.module.css';

const links = [
  { name: 'Dịch vụ', href: '#dich-vu' },
  { name: 'Cách đặt lịch', href: '#cach-dat-lich' },
];

export function Header(): JSX.Element {
  const [opened, { toggle, close }] = useDisclosure(false);

  const navigation = links.map((link) => (
    <a key={link.href} href={link.href} className={classes.link} onClick={close}>
      {link.name}
    </a>
  ));

  const buttons = (
    <>
      <Button component={Link} to="/signin" variant="default" radius="xl" size="md">
        Đăng nhập
      </Button>
      <Button component={Link} to="/register" radius="xl" size="md">
        Đăng ký
      </Button>
    </>
  );

  return (
    <>
      <AppShell.Header>
        <Container fluid h="100%">
          <Group justify="space-between" wrap="nowrap" h="100%">
            <UnstyledButton component={Link} to="/" className={classes.logoButton} aria-label="Trang chủ">
              <Logo width={240} />
            </UnstyledButton>
            <Group gap={0} visibleFrom="md">
              {navigation}
            </Group>
            <Group visibleFrom="md">{buttons}</Group>
            <Burger opened={opened} onClick={toggle} hiddenFrom="md" aria-label="Mở menu" />
          </Group>
        </Container>
      </AppShell.Header>
      <Drawer opened={opened} onClose={close} size="100%" title="Menu" hiddenFrom="md" returnFocus={false}>
        <Stack>
          {navigation}
          {buttons}
        </Stack>
      </Drawer>
    </>
  );
}
