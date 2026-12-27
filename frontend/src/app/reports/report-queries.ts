import { inject } from '@angular/core';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { WorkspaceService } from '../workspaces/workspace.service';
import { ReportFilters } from './report.models';
import { ReportService } from './report.service';

type ReportName = 'incomeExpense' | 'spendingByCategory' | 'cashFlow' | 'topCustomers' | 'unpaidInvoices' | 'insights';

/** Loads one report. Tabs that need the same report share the result. */
export function injectReport<N extends ReportName>(name: N, filters: () => ReportFilters) {
  type Result = Awaited<ReturnType<ReportService[N]>>;
  const reports = inject(ReportService);
  const workspace = inject(WorkspaceService);
  return injectQuery(() => ({
    queryKey: ['report', name, workspace.apiWorkspaceId(), filters()],
    queryFn: () => reports[name](filters()) as Promise<Result>,
    placeholderData: keepPreviousData
  }));
}
