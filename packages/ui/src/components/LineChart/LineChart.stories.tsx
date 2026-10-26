import type { Meta, StoryObj } from "@storybook/react-vite";
import { LineChart } from "./LineChart";

const days = Array.from({ length: 30 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 9, 1 + index));
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
});
const wave = (base: number, seed: number) =>
  days.map((_, index) =>
    Math.max(0, Math.round(base + base * 0.6 * Math.sin(index / 3 + seed))),
  );
const lastDays = (count: number) =>
  days.map((_, index) => index >= days.length - count);

const meta = {
  title: "Data/LineChart",
  component: LineChart,
  args: {
    "aria-label": "Views per day",
    labels: days,
    series: [
      {
        id: "youtube",
        label: "YouTube",
        slot: 1,
        values: wave(40, 0),
        provisional: lastDays(3),
      },
      { id: "tiktok", label: "TikTok", slot: 2, values: wave(120, 2) },
      {
        id: "instagram",
        label: "Instagram",
        slot: 3,
        values: [...Array(12).fill(null), ...wave(25, 4).slice(12)],
      },
    ],
  },
  parameters: { layout: "padded" },
} satisfies Meta<typeof LineChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeSeries: Story = {};
export const OneSeries: Story = {
  args: {
    series: [{ id: "views", label: "Views", slot: 1, values: wave(40, 1) }],
  },
};
export const Empty: Story = { args: { series: [] } };
