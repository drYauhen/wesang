import { useEffect, useState } from "react";
import {
  BrandIcon,
  Button,
  Checkbox,
  DialogTrigger,
  LineChart,
  Modal,
  ToggleButton,
  ToggleButtonGroup,
} from "@wesang/ui";
import type { PostStats, StatsMetric } from "@wesang/shared";
import { api, type AdminItem } from "./api";
import {
  chartData,
  latestTotal,
  platformSlot,
  type Alignment,
  type Grouping,
  type Period,
} from "./songStats";

const METRICS: Array<{ id: StatsMetric; label: string }> = [
  { id: "views", label: "Views" },
  { id: "likes", label: "Likes" },
  { id: "comments", label: "Comments" },
  { id: "shares", label: "Shares" },
];
const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 7, label: "7 days" },
  { id: 30, label: "30 days" },
  { id: 90, label: "90 days" },
  { id: "all", label: "All" },
];

interface Choice<T extends string | number> {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (value: T) => void;
}

function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: Choice<T>) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[String(value)]}
      onSelectionChange={(keys) =>
        onChange(
          options.find((option) => String(option.id) === String([...keys][0]))!
            .id,
        )
      }
    >
      {options.map((option) => (
        <ToggleButton key={option.id} id={String(option.id)}>
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

const format = (value: number | null) =>
  value === null ? "—" : value.toLocaleString();

function SongStats({
  song,
  labels,
  close,
}: {
  song: AdminItem;
  labels: Record<string, string>;
  close: () => void;
}) {
  const [posts, setPosts] = useState<PostStats[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<StatsMetric>("views");
  const [period, setPeriod] = useState<Period>(30);
  const [grouping, setGrouping] = useState<Grouping>("day");
  const [alignment, setAlignment] = useState<Alignment>("calendar");
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  useEffect(() => {
    api
      .songStats(song.id)
      .then((loaded) =>
        setPosts(
          [...loaded].sort(
            (a, b) => platformSlot(a.platform) - platformSlot(b.platform),
          ),
        ),
      )
      .catch((cause: Error) => setError(cause.message));
  }, [song.id]);

  const label = (platform: string) => labels[platform] ?? platform;
  const shown = (posts ?? []).filter((post) => !hidden.has(post.platform));
  const data = chartData(shown, { metric, period, grouping, alignment });
  const all = chartData(posts ?? [], { metric, period, grouping, alignment });
  const metricLabel = METRICS.find((entry) => entry.id === metric)!.label;
  const periodSum = (platform: string) => {
    const values =
      all.series
        .find((series) => series.platform === platform)
        ?.values.filter((value): value is number => value !== null) ?? [];
    return values.length > 0
      ? values.reduce((sum, value) => sum + value, 0)
      : null;
  };

  return (
    <div className="stats-dialog">
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {posts === null && !error && <p className="editor-hint">Loading…</p>}
      {posts?.length === 0 && (
        <p className="editor-hint">
          The song is not published on any platform yet.
        </p>
      )}

      {posts && posts.length > 0 && (
        <>
          <div className="stats-controls">
            <Choices
              label="Number"
              value={metric}
              options={METRICS}
              onChange={setMetric}
            />
            <Choices
              label="Period"
              value={period}
              options={PERIODS}
              onChange={setPeriod}
            />
            <Choices
              label="Grouping"
              value={grouping}
              options={[
                { id: "day", label: "Days" },
                { id: "week", label: "Weeks" },
              ]}
              onChange={setGrouping}
            />
            <Choices
              label="Time axis"
              value={alignment}
              options={[
                { id: "calendar", label: "Calendar" },
                { id: "publish", label: "From publish day" },
              ]}
              onChange={setAlignment}
            />
          </div>

          {/* The legend: a line per platform, switched on and off here; totals as the platform reports them now. */}
          <ul className="stats-platforms" aria-label="Platforms">
            {posts.map((post) => {
              const total = latestTotal(post, metric);
              const inPeriod = periodSum(post.platform);
              return (
                <li
                  key={post.platform}
                  className="stats-platform"
                  data-off={hidden.has(post.platform) ? "" : undefined}
                >
                  <Checkbox
                    isSelected={!hidden.has(post.platform)}
                    onChange={(on) =>
                      setHidden((now) => {
                        const next = new Set(now);
                        if (on) next.delete(post.platform);
                        else next.add(post.platform);
                        return next;
                      })
                    }
                  >
                    <span
                      className="stats-platform-key"
                      style={{
                        background: `var(--ws-chart-series-${platformSlot(post.platform)})`,
                      }}
                      aria-hidden="true"
                    />
                    <BrandIcon brand={post.platform} /> {label(post.platform)}
                  </Checkbox>
                  <span className="stats-platform-total">{format(total)}</span>
                  <span className="editor-hint">
                    {metricLabel.toLowerCase()} in all
                    {inPeriod !== null &&
                      ` · +${inPeriod.toLocaleString()} in the chart`}
                  </span>
                </li>
              );
            })}
          </ul>

          {data.labels.length > 0 && data.series.length > 0 ? (
            <LineChart
              aria-label={`${metricLabel} per ${grouping} on ${data.series.map((series) => label(series.platform)).join(", ")}`}
              labels={data.labels}
              series={data.series.map((series) => ({
                id: series.platform,
                label: label(series.platform),
                slot: platformSlot(series.platform),
                values: series.values,
                provisional: series.provisional,
              }))}
              height={260}
            />
          ) : (
            <p className="editor-hint">Switch a platform on to see its line.</p>
          )}

          <p className="editor-hint">
            Dotted: the last 3 days, the platforms may still recount them.
            YouTube gives its own numbers per day (Pacific time, 2–3 days late);
            TikTok and Instagram only totals, so a day is the increase between
            the collections (twice a day), and their history starts with the
            first collection. A decrease (a recount) shows as 0.
          </p>

          {data.series.length > 0 && (
            <details className="stats-table-toggle">
              <summary className="stats-table-summary">
                The numbers as a table
              </summary>
              <div className="stats-table-scroll">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th className="stats-table-head" scope="col">
                        {grouping === "day" ? "Day" : "Week"}
                      </th>
                      {data.series.map((series) => (
                        <th
                          key={series.platform}
                          className="stats-table-head"
                          scope="col"
                        >
                          {label(series.platform)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.labels.map((rowLabel, index) => (
                      <tr key={rowLabel}>
                        <th className="stats-table-head" scope="row">
                          {rowLabel}
                        </th>
                        {data.series.map((series) => (
                          <td
                            key={series.platform}
                            className="stats-table-cell"
                            data-provisional={
                              series.provisional[index] ? "" : undefined
                            }
                          >
                            {format(series.values[index])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}

      <div className="editor-actions">
        <Button variant="secondary" onPress={close}>
          Close
        </Button>
      </div>
    </div>
  );
}

/** "Statistics" on the song page: the posts' numbers over time, a line per platform. */
export function SongStatsButton({
  song,
  labels,
}: {
  song: AdminItem;
  labels: Record<string, string>;
}) {
  return (
    <DialogTrigger>
      <Button variant="secondary">Statistics</Button>
      <Modal title={`Statistics · ${song.title}`} size="lg">
        {({ close }) => <SongStats song={song} labels={labels} close={close} />}
      </Modal>
    </DialogTrigger>
  );
}
