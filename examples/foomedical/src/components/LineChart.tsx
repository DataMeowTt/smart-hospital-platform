// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { ChartData } from 'chart.js';
import { lazy, Suspense } from 'react';
import type { JSX } from 'react';

const lineChartOptions = {
  responsive: true,
  scales: {
    y: {
      // Leave room above and below, so that small changes do not look dramatic
      grace: '100%',
    },
  },
  elements: {
    line: { tension: 0.35, borderWidth: 4 },
    point: { radius: 6, hoverRadius: 9 },
  },
  plugins: {
    legend: {
      position: 'bottom' as const,
    },
  },
};

interface LineChartProps {
  readonly chartData: ChartData<'line', number[]>;
}

const AsyncLine = lazy(async () => {
  const { CategoryScale, Chart, Legend, LinearScale, LineElement, PointElement, Title, Tooltip } =
    await import('chart.js');
  Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);
  const { Line } = await import('react-chartjs-2');
  return { default: Line };
});

export function LineChart({ chartData }: LineChartProps): JSX.Element {
  return (
    <div className="my-5">
      <Suspense fallback={<div>Loading...</div>}>
        <AsyncLine options={lineChartOptions} data={chartData} />
      </Suspense>
    </div>
  );
}
