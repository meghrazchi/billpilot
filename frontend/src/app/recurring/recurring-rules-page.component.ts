import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { TransactionRequest } from '../transactions/transaction.models';
import { WorkspaceService } from '../workspaces/workspace.service';
import { InvoiceTemplate, RecurringRule, RecurringRunStatus, WorkspaceRecurringRun } from './recurring.models';
import { RecurringActivityDialogComponent } from './recurring-activity-dialog.component';
import { RecurringRuleDialogComponent } from './recurring-rule-dialog.component';
import { RecurringService } from './recurring.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';

type RuleStatusFilter = '' | 'ACTIVE' | 'PAUSED';

@Component({
  selector: 'app-recurring-rules-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    TranslatePipe
  ],
  template: `
    <section class="page-shell">
      <div class="recurring-layout">
        <header class="recurring-top">
          <div class="recurring-eyebrow">Recurring rules</div>
          <div class="recurring-toolbar">
            <div class="recurring-title">
              <h1>Automation Management</h1>
              <p>Manage your scheduled transactions and automated workflow triggers.</p>
            </div>
            <button mat-flat-button type="button" class="create-button" (click)="openCreate()" [disabled]="!activeWorkspaceId()">
              <mat-icon aria-hidden="true">add</mat-icon>
              Create rule
            </button>
          </div>
        </header>

        @if (!activeWorkspaceId()) {
          <div class="warning-alert">
            <div>
              <strong>Select or create a workspace to view recurring rules.</strong>
              <span>Automation rules are scoped to the active workspace.</span>
            </div>
            <a mat-flat-button routerLink="/workspaces">Go to Workspace</a>
          </div>
        }

        <div class="recurring-grid">
          <div class="recurring-main">
            <div class="kpi-grid">
              <mat-card class="kpi-card" appearance="outlined">
                <mat-card-content>
                  <div class="kpi-top">
                    <span class="kpi-icon tone-blue">
                      <mat-icon aria-hidden="true">schedule</mat-icon>
                    </span>
                    <small class="kpi-note">Upcoming (7 days)</small>
                  </div>
                  <strong class="kpi-value">{{ upcomingCount() }} Rules</strong>
                  <div class="kpi-sub">
                    <span>{{ rules().length }} total</span>
                    <span class="kpi-divider"></span>
                    <span>{{ totalVolumeLabel() }}</span>
                  </div>
                </mat-card-content>
              </mat-card>

              <mat-card class="kpi-card" appearance="outlined">
                <mat-card-content>
                  <div class="kpi-top">
                    <span class="kpi-icon tone-green">
                      <mat-icon aria-hidden="true">check_circle</mat-icon>
                    </span>
                    <small class="kpi-note">Successful Runs</small>
                  </div>
                  <strong class="kpi-value">{{ successfulRuns() }}</strong>
                  <div class="kpi-sub success-text">{{ successRateLabel() }}</div>
                </mat-card-content>
              </mat-card>

              <mat-card class="kpi-card" appearance="outlined">
                <mat-card-content>
                  <div class="kpi-top">
                    <span class="kpi-icon tone-red">
                      <mat-icon aria-hidden="true">warning</mat-icon>
                    </span>
                    <small class="kpi-note">Action Required</small>
                  </div>
                  <strong class="kpi-value">{{ pausedCount() }} Paused</strong>
                  <div class="kpi-sub danger-text">{{ actionNote() }}</div>
                </mat-card-content>
              </mat-card>
            </div>

            <div class="rules-head">
              <h2>Active Rules</h2>
              <div class="rules-actions">
                <button
                  mat-icon-button
                  type="button"
                  class="rules-action"
                  matTooltip="Filter"
                  (click)="cycleStatusFilter()"
                  [disabled]="!activeWorkspaceId()"
                >
                  <mat-icon aria-hidden="true">filter_list</mat-icon>
                </button>
                <button
                  mat-icon-button
                  type="button"
                  class="rules-action"
                  matTooltip="Search"
                  (click)="toggleSearch()"
                  [disabled]="!activeWorkspaceId()"
                >
                  <mat-icon aria-hidden="true">search</mat-icon>
                </button>
              </div>
            </div>

            @if (showSearch()) {
              <mat-card appearance="outlined" class="search-card">
                <mat-card-content class="search-row">
                  <mat-icon aria-hidden="true" class="search-icon">search</mat-icon>
                    <input
                      matInput
                      [placeholder]="'recurring.searchRulesPlaceholder' | t"
                      [value]="search()"
                      (input)="onSearchInput($event)"
                      [disabled]="!activeWorkspaceId()"
                  />
                  @if (statusFilter()) {
                    <span class="chip">{{ statusFilterLabel() }}</span>
                  }
                </mat-card-content>
              </mat-card>
            }

            <div class="rules-list">
              @for (rule of filteredRules(); track rule.id) {
                <mat-card
                  class="rule-card"
                  appearance="outlined"
                  [class.paused]="rule.isPaused"
                  [style.border-left-color]="accentColor(rule)"
                >
                  <mat-card-content class="rule-body">
                    <div class="rule-meta">
                      <span class="rule-pill" [style.background]="pillBg(rule)" [style.color]="pillFg(rule)">{{ rulePill(rule) }}</span>
                      <div class="rule-title">
                        <strong>{{ rule.name }}</strong>
                        <span>{{ ruleSubtitle(rule) }}</span>
                      </div>
                    </div>

                    <div class="rule-status">
                      <span class="status-chip" [class.paused]="rule.isPaused">
                        <i aria-hidden="true"></i>
                        {{ rule.isPaused ? 'Paused' : 'Active' }}
                      </span>
                    </div>

                    <div class="rule-detail">
                      <div>
                        <span class="detail-label">Frequency</span>
                        <strong>{{ frequencyLabel(rule) }}</strong>
                      </div>
                      <div>
                        <span class="detail-label">Amount</span>
                        <strong>{{ amountLabel(rule) }}</strong>
                      </div>
                      <div>
                        <span class="detail-label">Next Run</span>
                        <strong class="next-run">{{ rule.nextRunAt | date:'MMM d, y' }}</strong>
                      </div>
                    </div>

                    <div class="rule-actions">
                      <button mat-icon-button type="button" matTooltip="Edit rule" class="icon-action" (click)="openEdit(rule)">
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                      <button
                        mat-icon-button
                        type="button"
                        class="icon-action"
                        [matTooltip]="rule.isPaused ? 'Resume' : 'Pause'"
                        (click)="toggleRulePaused(rule)"
                      >
                        <mat-icon aria-hidden="true">{{ rule.isPaused ? 'play_arrow' : 'pause' }}</mat-icon>
                      </button>
                      <button
                        mat-icon-button
                        type="button"
                        class="icon-action"
                        matTooltip="Run now"
                        (click)="recurringService.runNowMutation.mutate(rule.id)"
                        [disabled]="rule.isPaused"
                      >
                        <mat-icon aria-hidden="true">flash_on</mat-icon>
                      </button>
                      <button mat-icon-button type="button" class="icon-action" matTooltip="Delete rule" (click)="deleteRule(rule)">
                        <mat-icon aria-hidden="true">delete</mat-icon>
                      </button>
                    </div>
                  </mat-card-content>
                </mat-card>
              } @empty {
                <mat-card appearance="outlined">
                  <mat-card-content class="empty-state">
                    <strong>No recurring rules yet.</strong>
                    <span>Create your first automation rule to generate transactions on a schedule.</span>
                    <button mat-flat-button type="button" (click)="openCreate()" [disabled]="!activeWorkspaceId()">
                      <mat-icon aria-hidden="true">add</mat-icon>
                      Create rule
                    </button>
                  </mat-card-content>
                </mat-card>
              }
            </div>
          </div>

          <aside class="recurring-aside">
            <mat-card appearance="outlined" class="aside-card">
              <mat-card-content>
                <div class="aside-head">
                  <strong>{{ 'recurring.activityLog' | t }}</strong>
                  <button mat-button type="button" class="aside-link" (click)="openActivityLog()" [disabled]="!activeWorkspaceId()">
                    {{ 'recurring.viewAll' | t }}
                  </button>
                </div>

                <div class="activity-list">
                  @for (item of activityLog(); track item.id) {
                    <div class="activity-row">
                      <span
                        class="activity-icon"
                        [class.success]="item.status === 'SUCCESS'"
                        [class.failed]="item.status === 'FAILED'"
                        [class.skipped]="item.status === 'SKIPPED'"
                      >
                        <mat-icon aria-hidden="true">{{ activityIcon(item.status) }}</mat-icon>
                      </span>
                      <div class="activity-text">
                        <strong>{{ item.ruleName }} {{ 'recurring.runLabel' | t }}</strong>
                        <span class="activity-sub" [class.error-text]="item.status === 'FAILED'">{{ activityMessage(item) }}</span>
                      </div>
                      <small class="activity-time">{{ timeAgo(item.runAt) }}</small>
                    </div>
                  } @empty {
                    <div class="empty-small">
                      <strong>{{ 'recurring.noActivityYet' | t }}</strong>
                      <span>{{ 'recurring.runsAppearAfterExecute' | t }}</span>
                    </div>
                  }
                </div>
              </mat-card-content>
            </mat-card>

            <mat-card appearance="outlined" class="aside-card optimize-card">
              <mat-card-content>
                <strong class="optimize-title">{{ 'recurring.ruleOptimization' | t }}</strong>
                <p class="optimize-copy">
                  {{ 'recurring.optimizationRecommendation' | t }}
                </p>
                <div class="optimize-pill">
                  <span>{{ 'recurring.potentialSavings' | t }}</span>
                  <strong>{{ potentialSavingsLabel() }}</strong>
                </div>
                <button mat-flat-button type="button" class="optimize-button" disabled>{{ 'recurring.applySuggestion' | t }}</button>
              </mat-card-content>
            </mat-card>

            <mat-card appearance="outlined" class="aside-card calendar-card">
              <mat-card-content>
                <div class="calendar-head">
                  <mat-icon aria-hidden="true">calendar_today</mat-icon>
                  <strong>{{ 'recurring.calendarView' | t }}</strong>
                </div>
                <div class="calendar-grid">
                  @for (label of weekdayLabels; track label) {
                    <span class="weekday">{{ label }}</span>
                  }
                  @for (cell of calendarCells(); track cell.key) {
                    <span
                      class="day"
                      [class.empty]="!cell.day"
                      [class.primary]="cell.tone === 'primary'"
                      [class.tertiary]="cell.tone === 'tertiary'"
                      [class.neutral]="cell.tone === 'neutral'"
                    >
                      {{ cell.day ?? '' }}
                    </span>
                  }
                </div>
              </mat-card-content>
            </mat-card>
          </aside>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .recurring-layout {
        width: min(1120px, 100%);
        margin: 0 auto;
      }

      .recurring-top {
        margin-bottom: 18px;
      }

      .recurring-eyebrow {
        color: #1f3b68;
        font-size: 14px;
        font-weight: 800;
        letter-spacing: 0;
        margin: 0 0 12px;
      }

      .recurring-toolbar {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 18px;
      }

      .recurring-title h1 {
        margin: 0;
        font-size: 28px;
        font-weight: 900;
        color: #0f172a;
      }

      .recurring-title p {
        margin: 6px 0 0;
        color: var(--bp-neutral);
        font-size: 14px;
        line-height: 1.4;
      }

      .create-button {
        flex: 0 0 auto;
        height: 40px;
        padding: 0 16px;
        border-radius: 10px;
        font-weight: 800;
        text-transform: none;
      }

      .create-button mat-icon {
        margin-right: 6px;
      }

      .warning-alert {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 14px 16px;
        border: 1px solid #fed7aa;
        border-radius: 8px;
        background: #fff7ed;
        color: #92400e;
        margin: 0 0 18px;
      }

      .warning-alert strong,
      .warning-alert span {
        display: block;
      }

      .warning-alert strong {
        font-size: 14px;
        font-weight: 800;
      }

      .warning-alert span {
        margin-top: 3px;
        color: #9a3412;
        font-size: 13px;
      }

      .warning-alert .mat-mdc-unelevated-button {
        flex: 0 0 auto;
        --mdc-filled-button-container-color: #f97316;
        --mdc-filled-button-label-text-color: #ffffff;
      }

      .recurring-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 320px;
        gap: 18px;
        align-items: start;
      }

      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 18px;
      }

      .kpi-card mat-card-content {
        padding: 18px !important;
      }

      .kpi-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 8px;
      }

      .kpi-icon {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .kpi-icon mat-icon {
        width: 20px;
        height: 20px;
        font-size: 20px;
        line-height: 20px;
        display: block;
      }

      .tone-blue {
        background: #eaf2ff;
        color: #1d4ed8;
      }

      .tone-green {
        background: #ecfdf5;
        color: #047857;
      }

      .tone-red {
        background: #fef2f2;
        color: #b91c1c;
      }

      .kpi-note {
        color: #94a3b8;
        font-size: 12px;
        font-weight: 800;
      }

      .kpi-value {
        display: block;
        font-size: 22px;
        font-weight: 900;
        color: #0f172a;
      }

      .kpi-sub {
        margin-top: 6px;
        color: #64748b;
        font-size: 12px;
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .kpi-divider {
        width: 4px;
        height: 4px;
        border-radius: 999px;
        background: #cbd5e1;
      }

      .success-text {
        color: #047857;
        font-weight: 800;
      }

      .danger-text {
        color: #b91c1c;
        font-weight: 800;
      }

      .rules-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin: 22px 0 10px;
      }

      .rules-head h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        color: #0f172a;
      }

      .rules-actions {
        display: flex;
        gap: 6px;
      }

      .rules-action {
        width: 36px;
        height: 36px;
        border: 1px solid #dbe3ef;
        border-radius: 10px;
        background: #ffffff;
        color: #334155;
      }

      .search-card mat-card-content {
        padding: 10px 12px !important;
      }

      .search-row {
        display: grid;
        grid-template-columns: 24px 1fr auto;
        gap: 10px;
        align-items: center;
      }

      .search-icon {
        color: #64748b;
        font-size: 20px;
        width: 20px;
        height: 20px;
      }

      .chip {
        padding: 4px 10px;
        border-radius: 999px;
        background: #eef2ff;
        color: #1d4ed8;
        font-size: 12px;
        font-weight: 900;
      }

      .rules-list {
        display: grid;
        gap: 12px;
      }

      .rule-card {
        border-left-width: 4px !important;
        background: #fbfbff;
      }

      .rule-card.paused {
        opacity: 0.7;
      }

      .rule-body {
        padding: 16px !important;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 14px 18px;
        align-items: start;
      }

      .rule-meta {
        display: flex;
        gap: 12px;
        align-items: flex-start;
      }

      .rule-pill {
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        white-space: nowrap;
        margin-top: 2px;
      }

      .rule-title strong {
        display: block;
        color: #0f172a;
        font-size: 14px;
        font-weight: 900;
      }

      .rule-title span {
        display: block;
        margin-top: 4px;
        color: #64748b;
        font-size: 12.5px;
        line-height: 1.35;
      }

      .rule-status {
        display: flex;
        justify-content: flex-end;
      }

      .status-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        background: #ecfdf5;
        color: #047857;
        font-size: 12px;
        font-weight: 900;
      }

      .status-chip i {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: #22c55e;
        display: inline-block;
      }

      .status-chip.paused {
        background: #f1f5f9;
        color: #64748b;
      }

      .status-chip.paused i {
        background: #94a3b8;
      }

      .rule-detail {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        padding-top: 10px;
        border-top: 1px solid #eef2f7;
      }

      .detail-label {
        display: block;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }

      .rule-detail strong {
        display: block;
        margin-top: 5px;
        color: #0f172a;
        font-size: 13px;
        font-weight: 900;
      }

      .next-run {
        color: #1d4ed8;
      }

      .rule-actions {
        grid-column: 2;
        align-self: end;
        display: flex;
        justify-content: flex-end;
        gap: 6px;
        padding-top: 10px;
      }

      .icon-action {
        --mdc-icon-button-state-layer-size: 36px;
        --mdc-icon-button-icon-size: 18px;
        width: 36px;
        height: 36px;
        min-width: 36px;
        padding: 0;
        border: 1px solid #dbe3ef;
        border-radius: 10px;
        background: #ffffff;
        color: #334155;
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .icon-action mat-icon {
        width: 18px;
        height: 18px;
        font-size: 18px;
        line-height: 18px;
        margin: 0;
      }

      .icon-action:disabled {
        opacity: 0.5;
      }

      .icon-action:not(:disabled):hover {
        background: #f8fafc;
      }

      .empty-state {
        padding: 18px !important;
        display: grid;
        justify-items: start;
        gap: 8px;
      }

      .empty-state strong {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
      }

      .empty-state span {
        color: #64748b;
        font-size: 13px;
      }

      .empty-state button {
        margin-top: 6px;
      }

      .empty-state mat-icon {
        margin-right: 6px;
      }

      .recurring-aside {
        display: grid;
        gap: 14px;
      }

      .aside-card mat-card-content {
        padding: 16px !important;
      }

      .aside-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }

      .aside-link {
        color: #1d4ed8;
        font-weight: 900;
        text-transform: none;
      }

      .activity-list {
        display: grid;
        gap: 10px;
      }

      .activity-row {
        display: grid;
        grid-template-columns: 34px minmax(0, 1fr) auto;
        gap: 12px;
        align-items: start;
        padding: 12px 12px;
        border: 1px solid #eef2f7;
        border-radius: 12px;
        background: #ffffff;
      }

      .activity-icon {
        width: 10px;
        height: 10px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-top: 0;
        justify-self: start;
      }

      .activity-icon mat-icon {
        width: 14px;
        height: 14px;
        font-size: 14px;
        line-height: 14px;
      }

      .activity-icon.success {
        background: #dcfce7;
        color: #16a34a;
      }

      .activity-icon.failed {
        background: #fee2e2;
        color: #dc2626;
      }

      .activity-icon.skipped {
        background: #dbeafe;
        color: #2563eb;
      }

      .activity-text strong {
        display: block;
        color: #0f172a;
        font-size: 12.5px;
        font-weight: 900;
        line-height: 1.15;
      }

      .activity-text {
        min-width: 0;
      }

      .activity-sub {
        display: block;
        margin-top: 3px;
        color: #64748b;
        font-size: 12px;
        line-height: 1.35;
      }

      .activity-sub.error-text {
        color: #dc2626;
      }

      .activity-time {
        color: #94a3b8;
        font-size: 11px;
        font-weight: 900;
        align-self: start;
        margin-top: 1px;
      }

      .empty-small {
        display: grid;
        justify-items: start;
        gap: 6px;
        padding: 8px 2px;
      }

      .empty-small strong {
        font-size: 12.5px;
        font-weight: 900;
        color: #0f172a;
      }

      .empty-small span {
        color: #94a3b8;
        font-size: 12px;
      }

      .optimize-card {
        background: #0b2b54;
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.12) !important;
      }

      .optimize-title {
        display: block;
        font-size: 14px;
        font-weight: 900;
      }

      .optimize-copy {
        margin: 10px 0 12px;
        color: rgba(226, 232, 240, 0.9);
        font-size: 12.5px;
        line-height: 1.4;
      }

      .optimize-pill {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        border-radius: 12px;
        padding: 10px 12px;
        background: rgba(255, 255, 255, 0.12);
        margin-bottom: 12px;
      }

      .optimize-pill span {
        color: rgba(226, 232, 240, 0.9);
        font-weight: 800;
        font-size: 12px;
      }

      .optimize-pill strong {
        font-weight: 900;
        font-size: 12px;
      }

      .optimize-button {
        width: 100%;
        border-radius: 12px;
        height: 40px;
        font-weight: 900;
        text-transform: none;
        --mdc-filled-button-container-color: #ffffff;
        --mdc-filled-button-label-text-color: #0b2b54;
      }

      .calendar-head {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        color: #0f172a;
      }

      .calendar-head mat-icon {
        width: 18px;
        height: 18px;
        font-size: 18px;
        color: #1d4ed8;
      }

      .calendar-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 6px;
      }

      .weekday {
        text-align: center;
        color: #94a3b8;
        font-size: 10px;
        font-weight: 900;
        text-transform: uppercase;
      }

      .day {
        height: 26px;
        border-radius: 999px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 900;
        color: #0f172a;
        background: #ffffff;
      }

      .day.empty {
        background: transparent;
        color: transparent;
      }

      .day.primary {
        background: #1d4ed8;
        color: #ffffff;
      }

      .day.tertiary {
        background: #ea580c;
        color: #ffffff;
      }

      .day.neutral {
        background: #e2e8f0;
        color: #0f172a;
      }

      @media (max-width: 980px) {
        .recurring-grid {
          grid-template-columns: 1fr;
        }

        .kpi-grid {
          grid-template-columns: 1fr;
        }

        .rule-body {
          grid-template-columns: 1fr;
        }

        .rule-actions {
          grid-column: 1;
          justify-content: flex-start;
        }

        .rule-detail {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class RecurringRulesPageComponent {
  readonly recurringService = inject(RecurringService);
  private readonly i18n = inject(I18nService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly dialog = inject(MatDialog);
  private readonly workspaceService = inject(WorkspaceService);

  readonly activeWorkspaceId = computed(() => this.workspaceService.activeWorkspace()?.id ?? null);

  readonly search = signal('');
  readonly showSearch = signal(false);
  readonly statusFilter = signal<RuleStatusFilter>('');

  readonly rules = computed(() => this.recurringService.rulesQuery.data() ?? []);

  private readonly categoryById = computed(() => {
    const map = new Map<string, string>();
    for (const category of this.categoryService.categories()) {
      map.set(category.id, category.name);
    }
    return map;
  });

  private readonly accountById = computed(() => {
    const map = new Map<string, { name: string; currency: string }>();
    for (const account of this.accountService.accounts()) {
      map.set(account.id, { name: account.name, currency: account.currency });
    }
    return map;
  });

  readonly filteredRules = computed(() => {
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.rules().filter((rule) => {
      if (status === 'ACTIVE' && rule.isPaused) return false;
      if (status === 'PAUSED' && !rule.isPaused) return false;
      if (!q) return true;
      const hay = `${rule.name} ${rule.templateData}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly upcomingCount = computed(() => {
    const now = new Date();
    const threshold = new Date(now);
    threshold.setDate(threshold.getDate() + 7);
    return this.rules().filter((rule) => {
      if (rule.isPaused) return false;
      const date = new Date(rule.nextRunAt);
      return date >= now && date <= threshold;
    }).length;
  });

  readonly pausedCount = computed(() => this.rules().filter((rule) => rule.isPaused).length);

  readonly activityLog = computed<WorkspaceRecurringRun[]>(() => (this.recurringService.runsQuery.data() ?? []).slice(0, 4));
  private readonly kpiRuns = computed<WorkspaceRecurringRun[]>(() => (this.recurringService.runsQuery.data() ?? []).slice(0, 50));

  readonly successfulRuns = computed(() => this.kpiRuns().filter((item) => item.status === 'SUCCESS').length);
  readonly successRateLabel = computed(() => {
    const log = this.kpiRuns();
    if (log.length === 0) return 'No runs yet';
    const successes = log.filter((item) => item.status === 'SUCCESS').length;
    const pct = Math.round((successes / log.length) * 1000) / 10;
    return `${pct}% success rate`;
  });

  readonly totalVolumeLabel = computed(() => {
    const totals = this.totalVolume();
    if (!totals.label) return 'No volume yet';
    return `${totals.label} total volume`;
  });

  readonly actionNote = computed(() => {
    const error = this.rules().find((rule) => Boolean(rule.lastError))?.lastError;
    if (error) return this.shortError(error);
    if (this.pausedCount() > 0) return 'Review paused rules';
    return 'All rules are operational';
  });

  readonly potentialSavingsLabel = computed(() => '$0.00 / mo');

  readonly weekdayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  private readonly calendarMonth = computed(() => {
    const today = new Date();
    return { year: today.getFullYear(), month: today.getMonth() };
  });

  readonly calendarCells = computed(() => {
    const { year, month } = this.calendarMonth();
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDay = first.getDay(); // 0=Sun..6=Sat
    const mondayIndex = (firstDay + 6) % 7; // 0=Mon..6=Sun
    const totalCells = 7 * 6;
    const dayToneByDay = this.calendarTonesForMonth(year, month);

    const cells: Array<{ key: string; day: number | null; tone: 'primary' | 'tertiary' | 'neutral' | null }> = [];
    for (let i = 0; i < totalCells; i += 1) {
      const day = i - mondayIndex + 1;
      if (day < 1 || day > daysInMonth) {
        cells.push({ key: `e:${i}`, day: null, tone: null });
        continue;
      }
      cells.push({ key: `d:${day}`, day, tone: dayToneByDay.get(day) ?? null });
    }
    return cells;
  });

  openCreate(): void {
    this.dialog.open(RecurringRuleDialogComponent, {
      data: { accounts: this.accountService.accounts(), categories: this.categoryService.categories() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.recurringService.createRuleMutation.mutate(result);
      }
    });
  }

  openEdit(rule: RecurringRule): void {
    this.dialog.open(RecurringRuleDialogComponent, {
      data: { rule, accounts: this.accountService.accounts(), categories: this.categoryService.categories() }
    }).afterClosed().subscribe((result) => {
      if (result) {
        this.recurringService.updateRuleMutation.mutate({ ruleId: rule.id, request: result });
      }
    });
  }

  toggleRulePaused(rule: RecurringRule): void {
    if (rule.isPaused) {
      this.recurringService.resumeRuleMutation.mutate(rule.id);
    } else {
      this.recurringService.pauseRuleMutation.mutate(rule.id);
    }
  }

  toggleSearch(): void {
    this.showSearch.set(!this.showSearch());
    if (!this.showSearch()) {
      this.search.set('');
    }
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
  }

  cycleStatusFilter(): void {
    const current = this.statusFilter();
    if (current === '') {
      this.statusFilter.set('ACTIVE');
    } else if (current === 'ACTIVE') {
      this.statusFilter.set('PAUSED');
    } else {
      this.statusFilter.set('');
    }
  }

  statusFilterLabel(): string {
    const value = this.statusFilter();
    if (value === 'ACTIVE') return 'Active';
    if (value === 'PAUSED') return 'Paused';
    return '';
  }

  accentColor(rule: RecurringRule): string {
    if (rule.isPaused) return '#cbd5e1';
    if (rule.targetType === 'INVOICE') return '#ea580c';
    const template = this.parseTransactionTemplate(rule);
    if (template?.type === 'INCOME') return '#16a34a';
    return '#1d4ed8';
  }

  pillBg(rule: RecurringRule): string {
    if (rule.isPaused) return '#f1f5f9';
    if (rule.targetType === 'INVOICE') return '#fff7ed';
    const template = this.parseTransactionTemplate(rule);
    if (template?.type === 'INCOME') return '#ecfdf5';
    return '#eef2ff';
  }

  pillFg(rule: RecurringRule): string {
    if (rule.isPaused) return '#64748b';
    if (rule.targetType === 'INVOICE') return '#9a3412';
    const template = this.parseTransactionTemplate(rule);
    if (template?.type === 'INCOME') return '#047857';
    return '#1d4ed8';
  }

  rulePill(rule: RecurringRule): string {
    if (rule.targetType === 'INVOICE') return 'Invoice';
    const template = this.parseTransactionTemplate(rule);
    const categoryName = template?.categoryId ? this.categoryById().get(String(template.categoryId)) : null;
    if (categoryName) return this.shortPill(categoryName);
    if (template?.type) return template.type;
    return 'Transaction';
  }

  ruleSubtitle(rule: RecurringRule): string {
    if (rule.targetType === 'INVOICE') {
      const invoice = this.parseInvoiceTemplate(rule);
      if (invoice?.customerName) return `Invoice to ${invoice.customerName}`;
      return 'Invoice automation';
    }
    const template = this.parseTransactionTemplate(rule);
    if (!template) return 'Transaction automation';
    const accountName = template.accountId ? this.accountById().get(template.accountId)?.name : null;
    const categoryName = template.categoryId ? this.categoryById().get(String(template.categoryId)) : null;
    const description = template.description?.trim() || null;
    if (description) return description;
    const parts = [categoryName ? `Category: ${categoryName}` : null, accountName ? `From ${accountName}` : null].filter(Boolean) as string[];
    return parts.join(' · ') || 'Transaction automation';
  }

  frequencyLabel(rule: RecurringRule): string {
    const freq = rule.frequency;
    if (freq === 'WEEKLY') {
      const weekday = this.weekdayName(rule.startDate);
      return weekday ? `Weekly (${weekday})` : 'Weekly';
    }
    if (freq === 'MONTHLY') {
      const day = this.dayOfMonth(rule.startDate);
      return day ? `Monthly (Day ${day})` : 'Monthly';
    }
    if (freq === 'YEARLY') return 'Yearly';
    return String(freq);
  }

  amountLabel(rule: RecurringRule): string {
    if (rule.targetType === 'INVOICE') {
      const invoice = this.parseInvoiceTemplate(rule);
      if (invoice) return this.formatMoney(Number(invoice.amount), invoice.currency);
      return '—';
    }
    const template = this.parseTransactionTemplate(rule);
    if (template) {
      const currency = template.currency || this.accountById().get(template.accountId)?.currency || 'USD';
      return this.formatMoney(template.amount, currency);
    }
    return '—';
  }

  activityTone(status: RecurringRunStatus): string {
    if (status === 'SUCCESS') return 'success';
    if (status === 'FAILED') return 'failed';
    return 'skipped';
  }

  activityIcon(status: RecurringRunStatus): string {
    if (status === 'SUCCESS') return 'done_all';
    if (status === 'FAILED') return 'error';
    return 'cached';
  }

  activityMessage(item: WorkspaceRecurringRun): string {
    if (item.status === 'FAILED') return item.message || this.i18n.t('recurring.executionFailed');
    if (item.status === 'SKIPPED') return item.message || this.i18n.t('recurring.skipped');
    return item.message || this.i18n.t('recurring.executedSuccessfully');
  }

  timeAgo(iso: string): string {
    const dt = new Date(iso);
    const diffMs = dt.getTime() - Date.now();
    const diffSec = Math.round(diffMs / 1000);
    const abs = Math.abs(diffSec);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    if (abs < 60) return rtf.format(diffSec, 'second');
    const diffMin = Math.round(diffSec / 60);
    if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
    const diffHr = Math.round(diffMin / 60);
    if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
    const diffDay = Math.round(diffHr / 24);
    return rtf.format(diffDay, 'day');
  }

  private totalVolume(): { label: string | null } {
    const totalsByCurrency = new Map<string, number>();
    for (const rule of this.rules()) {
      if (rule.targetType === 'INVOICE') {
        const invoice = this.parseInvoiceTemplate(rule);
        if (!invoice) continue;
        const currency = invoice.currency || 'USD';
        const amount = Number(invoice.amount);
        if (!Number.isFinite(amount)) continue;
        totalsByCurrency.set(currency, (totalsByCurrency.get(currency) ?? 0) + amount);
        continue;
      }
      const template = this.parseTransactionTemplate(rule);
      if (!template) continue;
      const currency = template.currency || this.accountById().get(template.accountId)?.currency || 'USD';
      totalsByCurrency.set(currency, (totalsByCurrency.get(currency) ?? 0) + template.amount);
    }

    if (totalsByCurrency.size === 0) return { label: null };
    if (totalsByCurrency.size === 1) {
      const [currency, total] = Array.from(totalsByCurrency.entries())[0];
      return { label: this.formatMoney(total, currency) };
    }
    const parts = Array.from(totalsByCurrency.entries())
      .slice(0, 2)
      .map(([currency, total]) => `${currency} ${Math.round(total).toLocaleString()}`);
    const suffix = totalsByCurrency.size > 2 ? '…' : '';
    return { label: `${parts.join(' + ')}${suffix}` };
  }

  private parseTransactionTemplate(rule: RecurringRule): TransactionRequest | null {
    if (rule.targetType !== 'TRANSACTION') return null;
    try {
      const value = JSON.parse(rule.templateData);
      if (!value || typeof value !== 'object') return null;
      if (!('amount' in value) || !('accountId' in value) || !('type' in value) || !('date' in value)) return null;
      return value as TransactionRequest;
    } catch {
      return null;
    }
  }

  private parseInvoiceTemplate(rule: RecurringRule): InvoiceTemplate | null {
    if (rule.targetType !== 'INVOICE') return null;
    try {
      const value = JSON.parse(rule.templateData);
      if (!value || typeof value !== 'object') return null;
      if (!('amount' in value) || !('currency' in value) || !('customerName' in value)) return null;
      return value as InvoiceTemplate;
    } catch {
      return null;
    }
  }

  private shortPill(value: string): string {
    return value.trim().slice(0, 14).toUpperCase();
  }

  private shortError(error: string): string {
    const message = error.trim();
    if (message.length <= 36) return message;
    return `${message.slice(0, 33)}...`;
  }

  private weekdayName(dateIso: string): string | null {
    const dt = new Date(dateIso);
    const weekday = dt.getDay();
    const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return labels[weekday] ?? null;
  }

  private dayOfMonth(dateIso: string): number | null {
    const dt = new Date(dateIso);
    const day = dt.getDate();
    return Number.isFinite(day) ? day : null;
  }

  private formatMoney(amount: number, currency: string): string {
    if (!Number.isFinite(amount)) return '—';
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
    } catch {
      return `${currency} ${amount.toFixed(2)}`;
    }
  }

  private calendarTonesForMonth(year: number, month: number): Map<number, 'primary' | 'tertiary' | 'neutral'> {
    const tones = new Map<number, 'primary' | 'tertiary' | 'neutral'>();
    for (const rule of this.rules()) {
      const dt = new Date(rule.nextRunAt);
      if (dt.getFullYear() !== year || dt.getMonth() !== month) continue;
      const day = dt.getDate();
      const tone = rule.isPaused ? 'neutral' : rule.targetType === 'INVOICE' ? 'tertiary' : 'primary';
      if (!tones.has(day)) tones.set(day, tone);
    }
    return tones;
  }

  openActivityLog(): void {
    this.dialog.open(RecurringActivityDialogComponent, {
      data: { runs: this.recurringService.runsQuery.data() ?? [] }
    });
  }

  deleteRule(rule: RecurringRule): void {
    const ok = window.confirm(`Delete "${rule.name}"? This will also remove its run history.`);
    if (!ok) return;
    this.recurringService.deleteRuleMutation.mutate(rule.id);
  }
}
