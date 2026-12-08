// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { NativeSelect, SimpleGrid, Stack, TextInput } from '@mantine/core';
import type { Address } from '@medplum/fhirtypes';
import type { JSX } from 'react';

const USE_OPTIONS = [
  { value: '', label: 'Chọn' },
  { value: 'home', label: 'Nhà riêng' },
  { value: 'work', label: 'Nơi làm việc' },
  { value: 'temp', label: 'Tạm trú' },
  { value: 'old', label: 'Địa chỉ cũ' },
  { value: 'billing', label: 'Nhận hóa đơn' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'Chọn' },
  { value: 'physical', label: 'Nơi ở' },
  { value: 'postal', label: 'Nhận thư' },
  { value: 'both', label: 'Nơi ở và nhận thư' },
];

export interface AddressFieldsProps {
  readonly value: Address;
  readonly onChange: (value: Address) => void;
}

export function AddressFields(props: AddressFieldsProps): JSX.Element {
  const { value, onChange } = props;

  function update(changes: Partial<Address>): void {
    onChange({ ...value, ...changes });
  }

  function updateLine(index: 0 | 1, text: string): void {
    const line = [value.line?.[0] ?? '', value.line?.[1] ?? '', ...(value.line?.slice(2) ?? [])];
    line[index] = text;
    while (line.length > 0 && !line[line.length - 1]) {
      line.pop();
    }
    update({ line: line.length > 0 ? line : undefined });
  }

  return (
    <Stack>
      <TextInput
        label="Số nhà, tên đường"
        placeholder="Ví dụ: 12 Trần Phú"
        value={value.line?.[0] ?? ''}
        onChange={(e) => updateLine(0, e.currentTarget.value)}
      />
      <TextInput
        label="Địa chỉ bổ sung"
        placeholder="Căn hộ, tầng, phường/xã (không bắt buộc)"
        value={value.line?.[1] ?? ''}
        onChange={(e) => updateLine(1, e.currentTarget.value)}
      />
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        <TextInput
          label="Thành phố"
          placeholder="Thành phố"
          value={value.city ?? ''}
          onChange={(e) => update({ city: e.currentTarget.value || undefined })}
        />
        <TextInput
          label="Tỉnh"
          placeholder="Tỉnh"
          value={value.state ?? ''}
          onChange={(e) => update({ state: e.currentTarget.value || undefined })}
        />
        <TextInput
          label="Mã bưu chính"
          placeholder="Mã bưu chính"
          value={value.postalCode ?? ''}
          onChange={(e) => update({ postalCode: e.currentTarget.value || undefined })}
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <NativeSelect
          label="Loại địa chỉ"
          data={USE_OPTIONS}
          value={value.use ?? ''}
          onChange={(e) => update({ use: (e.currentTarget.value || undefined) as Address['use'] })}
        />
        <NativeSelect
          label="Dùng để"
          data={TYPE_OPTIONS}
          value={value.type ?? ''}
          onChange={(e) => update({ type: (e.currentTarget.value || undefined) as Address['type'] })}
        />
      </SimpleGrid>
    </Stack>
  );
}
