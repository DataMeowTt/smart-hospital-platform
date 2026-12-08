// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import {
  Accordion,
  Badge,
  Box,
  Button,
  Card,
  Group,
  List,
  Modal,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { IconCalendarCheck, IconCheck, IconDiscount, IconMessageCircle, IconStethoscope } from '@tabler/icons-react';
import type { JSX } from 'react';
import { useState } from 'react';
import { InfoSection } from '../../components/InfoSection';

// Sample content only: plans, prices and terms are not connected to a backend.

type BillingCycle = 'monthly' | 'yearly';

interface Plan {
  readonly name: string;
  readonly description: string;
  readonly monthlyPrice: number;
  readonly features: string[];
}

const MONTHS_CHARGED_PER_YEAR = 10;

const benefits = [
  {
    icon: IconCalendarCheck,
    title: 'Được khám sớm hơn',
    description: 'Thành viên được ưu tiên đặt lịch, khám trong ngày hoặc ngày hôm sau khi còn chỗ.',
  },
  {
    icon: IconMessageCircle,
    title: 'Được tư vấn tại nhà',
    description:
      'Nhắn tin cho đội ngũ chăm sóc và nhận trả lời trong 4 giờ làm việc, kèm một buổi khám qua video mỗi tháng.',
  },
  {
    icon: IconStethoscope,
    title: 'Phát hiện sớm vấn đề',
    description: 'Một lần khám tổng quát cho mỗi 12 tháng thành viên, có bác sĩ giải thích kết quả.',
  },
  {
    icon: IconDiscount,
    title: 'Tiết kiệm chi phí',
    description: 'Giảm 10% xét nghiệm và chẩn đoán hình ảnh mà bảo hiểm không chi trả.',
  },
];

const basicPlan: Plan = {
  name: 'Cơ bản',
  description: 'Có sẵn với mọi tài khoản',
  monthlyPrice: 0,
  features: ['Đặt lịch trực tuyến', 'Xem hồ sơ và kết quả xét nghiệm', 'Trả lời trong 2 ngày làm việc'],
};

const plusPlan: Plan = {
  name: 'Plus',
  description: 'Dành cho một người',
  monthlyPrice: 199000,
  features: [
    'Mọi quyền lợi của gói Cơ bản',
    'Ưu tiên đặt lịch',
    'Trả lời trong 4 giờ làm việc',
    '1 buổi khám qua video mỗi tháng',
    '1 lần khám tổng quát mỗi 12 tháng',
    'Giảm 10% xét nghiệm ngoài bảo hiểm',
  ],
};

const familyPlan: Plan = {
  name: 'Gia đình',
  description: 'Dành cho tối đa 4 người',
  monthlyPrice: 449000,
  features: ['Mỗi người có đủ quyền lợi gói Plus', 'Một hóa đơn cho cả nhà', 'Nhắc lịch tiêm chủng cho trẻ'],
};

const plans = [basicPlan, plusPlan, familyPlan];

const questions = [
  {
    question: 'Gói thành viên có thay thế bảo hiểm y tế không?',
    answer:
      'Không. Gói thành viên chỉ gồm các dịch vụ bổ sung nêu ở đây. Bạn vẫn cần bảo hiểm y tế cho việc điều trị, nằm viện và thuốc.',
  },
  {
    question: 'Tôi có thể đổi giữa trả theo tháng và theo năm không?',
    answer: 'Có. Thay đổi áp dụng từ kỳ gia hạn tiếp theo, nên bạn không phải trả hai lần cho cùng một kỳ.',
  },
  {
    question: 'Nếu tôi hủy gói thì sao?',
    answer:
      'Bạn giữ quyền lợi đến hết kỳ đã thanh toán, sau đó chuyển về gói Cơ bản. Hồ sơ sức khỏe của bạn vẫn xem được.',
  },
  {
    question: 'Tôi có thể dùng ưu tiên đặt lịch khi cấp cứu không?',
    answer: 'Không. Khi khẩn cấp, hãy gọi 115 hoặc đến khoa cấp cứu gần nhất.',
  },
];

function getPrice(plan: Plan, cycle: BillingCycle): number {
  return cycle === 'yearly' ? plan.monthlyPrice * MONTHS_CHARGED_PER_YEAR : plan.monthlyPrice;
}

function formatPrice(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} ₫`;
}

export function MembershipPlans(): JSX.Element {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<Plan>();
  const period = cycle === 'yearly' ? 'năm' : 'tháng';

  return (
    <>
      <InfoSection title="Vì sao nên là thành viên">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl" pt="xl">
          {benefits.map(({ icon: Icon, title, description }) => (
            <Group key={title} wrap="nowrap" align="flex-start">
              <ThemeIcon variant="light" size="xl" radius="md">
                <Icon size={22} />
              </ThemeIcon>
              <div>
                <Text fw={600}>{title}</Text>
                <Text size="sm" c="dimmed">
                  {description}
                </Text>
              </div>
            </Group>
          ))}
        </SimpleGrid>
      </InfoSection>

      <Group justify="space-between" mb="md">
        <Title order={2}>Chọn gói của bạn</Title>
        <SegmentedControl
          aria-label="Kỳ thanh toán"
          value={cycle}
          onChange={(value) => setCycle(value as BillingCycle)}
          data={[
            { value: 'monthly', label: 'Theo tháng' },
            { value: 'yearly', label: 'Theo năm (miễn phí 2 tháng)' },
          ]}
        />
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 3 }} mb="xl">
        {plans.map((plan) => (
          <Card key={plan.name} withBorder radius="md" shadow="sm" p="lg">
            <Title order={3}>{plan.name}</Title>
            <Text size="sm" c="dimmed">
              {plan.description}
            </Text>
            <Box my="md" mih={72}>
              <Text fz={24} fw={700} lh={1.3}>
                {plan.monthlyPrice === 0 ? 'Miễn phí' : formatPrice(getPrice(plan, cycle))}
              </Text>
              {plan.monthlyPrice > 0 && (
                <Text size="sm" c="dimmed">
                  mỗi {period}
                </Text>
              )}
              {plan.monthlyPrice > 0 && cycle === 'yearly' && (
                <Text size="sm" c="teal.8" fw={500}>
                  Tiết kiệm {formatPrice(plan.monthlyPrice * 12 - getPrice(plan, 'yearly'))}
                </Text>
              )}
            </Box>
            <List size="sm" spacing="xs" mb="lg" icon={<IconCheck size={16} color="var(--mantine-color-teal-8)" />}>
              {plan.features.map((feature) => (
                <List.Item key={feature}>{feature}</List.Item>
              ))}
            </List>
            {plan.monthlyPrice > 0 ? (
              <Button mt="auto" onClick={() => setSelectedPlan(plan)}>
                Chọn gói {plan.name}
              </Button>
            ) : (
              <Badge mt="auto" size="lg" variant="light" color="gray" fullWidth tt="none">
                Không cần đăng ký
              </Badge>
            )}
          </Card>
        ))}
      </SimpleGrid>

      <InfoSection title="Cách thanh toán">
        <Table.ScrollContainer minWidth={480}>
          <Table verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th />
                <Table.Th>Theo tháng</Table.Th>
                <Table.Th>Theo năm</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr>
                <Table.Th>Thời điểm thanh toán</Table.Th>
                <Table.Td>Hằng tháng, vào ngày bạn tham gia</Table.Td>
                <Table.Td>Mỗi năm một lần, vào ngày bạn tham gia</Table.Td>
              </Table.Tr>
              {[plusPlan, familyPlan].map((plan) => (
                <Table.Tr key={plan.name}>
                  <Table.Th>Gói {plan.name}, 12 tháng</Table.Th>
                  <Table.Td>{formatPrice(plan.monthlyPrice * 12)}</Table.Td>
                  <Table.Td>{formatPrice(getPrice(plan, 'yearly'))}</Table.Td>
                </Table.Tr>
              ))}
              <Table.Tr>
                <Table.Th>Nếu bạn hủy</Table.Th>
                <Table.Td>Giữ quyền lợi đến hết tháng đã thanh toán</Table.Td>
                <Table.Td>
                  Hoàn tiền toàn bộ trong 14 ngày nếu chưa sử dụng, sau đó giữ quyền lợi đến hết năm đã thanh toán
                </Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Th>Phù hợp với</Table.Th>
                <Table.Td>Người muốn dùng thử trước</Table.Td>
                <Table.Td>Người khám thường xuyên, muốn tiết kiệm</Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        <Text size="sm" c="dimmed" mt="md">
          Gói tự động gia hạn. Chúng tôi nhắc bạn trước 3 ngày với gói tháng và trước 30 ngày với gói năm.
        </Text>
      </InfoSection>

      <InfoSection title="Câu hỏi thường gặp">
        <Accordion>
          {questions.map(({ question, answer }) => (
            <Accordion.Item key={question} value={question}>
              <Accordion.Control>{question}</Accordion.Control>
              <Accordion.Panel>{answer}</Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      </InfoSection>

      <Modal opened={!!selectedPlan} onClose={() => setSelectedPlan(undefined)} title="Gói của bạn" centered>
        {selectedPlan && (
          <Stack>
            <Group justify="space-between">
              <Text fw={600}>
                Gói {selectedPlan.name}, trả theo {period}
              </Text>
              <Text fw={600}>
                {formatPrice(getPrice(selectedPlan, cycle))} / {period}
              </Text>
            </Group>
            <Text size="sm">
              Đăng ký trực tuyến chưa mở nên bạn chưa bị tính phí. Tài khoản của bạn vẫn ở gói Cơ bản.
            </Text>
            <Button onClick={() => setSelectedPlan(undefined)}>Quay lại các gói</Button>
          </Stack>
        )}
      </Modal>
    </>
  );
}
