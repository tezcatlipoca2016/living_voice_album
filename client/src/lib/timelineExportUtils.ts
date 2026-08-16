export type TimelineExportEntry = { id: number; title: string; dateLabel: string | null; year: number | null; description: string | null };

export function paginateTimelineEntries(entries: TimelineExportEntry[], entriesPerPage = 7) {
  const pages: TimelineExportEntry[][] = [];
  for (let start = 0; start < entries.length; start += entriesPerPage) pages.push(entries.slice(start, start + entriesPerPage));
  return pages;
}
