// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { AppShell, Burger, Container, Group, Menu, UnstyledButton, useMantineTheme } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { ResourceAvatar, useMedplumProfile } from '@medplum/react';
import { IconChevronDown, IconLink, IconLogout, IconSettings, IconUserCircle } from '@tabler/icons-react';
import cx from 'clsx';
import { useState } from 'react';
import type { JSX } from 'react';
import { NavLink, useNavigate } from 'react-router';
import classes from './Header.module.css';
import { Logo } from './Logo';

const navigation = [
  { name: 'Hồ sơ sức khỏe', href: '/health-record' },
  { name: 'Tin nhắn', href: '/Communication' },
  { name: 'Kế hoạch chăm sóc', href: '/care-plan' },
  { name: 'Đặt lịch khám', href: '/get-care' },
];

export function Header(): JSX.Element {
  const navigate = useNavigate();
  const profile = useMedplumProfile();
  const theme = useMantineTheme();
  const [opened, { toggle }] = useDisclosure(false);
  const [userMenuOpened, setUserMenuOpened] = useState(false);

  return (
    <AppShell.Header>
      <Container fluid>
        <div className={classes.inner}>
          <UnstyledButton className={classes.logoButton} onClick={() => navigate('/')?.catch(console.error)}>
            <Logo width={240} />
          </UnstyledButton>
          <Group gap={5} wrap="nowrap" className={classes.links}>
            {navigation.map((link) => (
              <NavLink
                key={link.name}
                to={link.href}
                className={({ isActive }) => cx(classes.link, isActive && classes.linkActive)}
              >
                {link.name}
              </NavLink>
            ))}
          </Group>
          <Menu
            width={260}
            shadow="xl"
            position="bottom-end"
            transitionProps={{ transition: 'pop-top-right' }}
            onClose={() => setUserMenuOpened(false)}
            onOpen={() => setUserMenuOpened(true)}
          >
            <Menu.Target>
              <UnstyledButton className={cx(classes.user, { [classes.userActive]: userMenuOpened })}>
                <Group gap={7} wrap="nowrap">
                  <ResourceAvatar radius="xl" value={profile} />
                  <IconChevronDown size={12} stroke={1.5} />
                </Group>
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<IconUserCircle size={16} color={theme.colors.red[6]} stroke={1.5} />}
                onClick={() => navigate('/account/profile')?.catch(console.error)}
              >
                Thông tin cá nhân
              </Menu.Item>
              <Menu.Item
                leftSection={<IconSettings size={16} color={theme.colors.blue[6]} stroke={1.5} />}
                onClick={() => navigate('/settings')?.catch(console.error)}
              >
                Cài đặt
              </Menu.Item>
              <Menu.Item
                leftSection={<IconLink size={16} color={theme.colors.teal[6]} stroke={1.5} />}
                onClick={() => navigate('/smart-health-links')?.catch(console.error)}
              >
                Chia sẻ hồ sơ
              </Menu.Item>
              <Menu.Item
                leftSection={<IconLogout size={16} color={theme.colors.gray[6]} stroke={1.5} />}
                onClick={() => navigate('/signout')?.catch(console.error)}
              >
                Đăng xuất
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <Burger opened={opened} onClick={toggle} className={classes.burger} size="sm" />
        </div>
      </Container>
    </AppShell.Header>
  );
}
