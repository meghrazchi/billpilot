import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { I18nService } from '../i18n/i18n.service';
import { TranslatePipe } from '../i18n/translate.pipe';
import { DialogsService } from '../shared/dialogs.service';
import { DayPipe, Formatter, MoneyPipe } from '../shared/format';
import { frequencyLabels, runStatusLabels } from '../shared/labels';
import { NotifyService } from '../shared/notify.service';
import { EmptyStateComponent } from '../shared/ui/empty-state.component';
import { IconTileComponent } from '../shared/ui/icon-tile.component';
import { PageHeaderComponent } from '../shared/ui/page-header.component';
import { QueryStateComponent } from '../shared/ui/query-state.component';
import { WorkspaceService } from '../workspaces/workspace.service';
import { RecurringRule } from './recurring.models';
import { RecurringRuleDialogComponent } from './recurring-rule-dialog.component';
import { RecurringService } from './recurring.service';
import { readTemplate } from './recurring-template';

@Component({
  selector: 'app-recurring-rules-page',
  imports: [
    DayPipe, EmptyStateComponent, IconTileComponent, MatButtonModule, MatIconModule, MatMenuModule, MoneyPipe,
    PageHeaderComponent, QueryStateComponent, TranslatePipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [heading]="'Recurring' | t" [subheading]="'Rent, salary and subscriptions are added for you on their date.' | t">
        @if (workspace.canEdit() && rows().length) {
          <button mat-stroked-button type="button" (click)="edit()">{{ 'Add recurring entry' | t }}</button>
        }
      </app-page-header>

      <section class="card flush">
        @if (recurring.rulesQuery.isSuccess()) {
          <ul class="rows">
            @for (row of rows(); track row.rule.id) {
              <li class="row">
                <app-icon-tile [icon]="row.icon" [color]="row.color" />
                <div class="row-main">
                  @if (workspace.canEdit()) {
                    <button class="row-title" type="button" (click)="edit(row.rule)">{{ row.rule.name }}</button>
                  } @else {
                    <span class="row-title">{{ row.rule.name }}</span>
                  }
                  <span class="row-meta">{{ row.details }}</span>
                  @if (row.rule.lastError; as problem) {
                    <span class="problem">{{ problem | t }}</span>
                  }
                </div>
                @if (row.rule.isPaused) {
                  <span class="badge">{{ 'Paused' | t }}</span>
                } @else if (row.rule.lastError) {
                  <span class="badge bad">{{ 'Failed' | t }}</span>
                }
                @if (row.template; as template) {
                  <span class="amount" [class.good]="template.kind === 'INCOME'">{{ template.amount | money: template.currency }}</span>
                }
                @if (workspace.canEdit()) {
                  <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [attr.aria-label]="'Actions for {name}' | t: { name: row.rule.name }">
                    <mat-icon fontSet="material-icons-outlined">more_vert</mat-icon>
                  </button>
                  <mat-menu #menu="matMenu">
                    <button mat-menu-item type="button" (click)="edit(row.rule)">{{ 'Edit' | t }}</button>
                    <button mat-menu-item type="button" (click)="runNow(row.rule)">{{ 'Add now' | t }}</button>
                    <button mat-menu-item type="button" (click)="togglePause(row.rule)">{{ (row.rule.isPaused ? 'Resume' : 'Pause') | t }}</button>
                    <button mat-menu-item type="button" (click)="remove(row.rule)">{{ 'Delete' | t }}</button>
                  </mat-menu>
                }
              </li>
            } @empty {
              <li>
                <app-empty-state icon="autorenew" [heading]="'Nothing recurring yet' | t" [text]="'Add your rent, salary or a subscription once, and it is entered on every date.' | t">
                  @if (workspace.canEdit()) {
                    <button mat-flat-button type="button" (click)="edit()">{{ 'Add recurring entry' | t }}</button>
                  }
                </app-empty-state>
              </li>
            }
          </ul>
        } @else {
          <app-query-state [query]="recurring.rulesQuery" />
        }
      </section>

      @if (recentRuns().length) {
        <section class="card flush">
          <div class="card-head"><h2>{{ 'Recent activity' | t }}</h2></div>
          <ul class="rows">
            @for (run of recentRuns(); track run.id) {
              <li class="row">
                <div class="row-main">
                  <span class="row-title">{{ run.ruleName }}</span>
                  <span class="row-meta">{{ run.runAt | day: 'dateTime' }}{{ run.status !== 'SUCCESS' && run.message ? ' · ' + (run.message | t) : '' }}</span>
                </div>
                <span class="badge" [class.good]="run.status === 'SUCCESS'" [class.bad]="run.status === 'FAILED'">{{ statusLabels[run.status] | t }}</span>
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `.problem { color: var(--bad); font-size: 13px; }`
})
export class RecurringRulesPageComponent {
  readonly recurring = inject(RecurringService);
  readonly workspace = inject(WorkspaceService);
  private readonly accounts = inject(AccountService);
  private readonly categories = inject(CategoryService);
  private readonly dialogs = inject(DialogsService);
  private readonly notify = inject(NotifyService);
  private readonly formatter = inject(Formatter);
  private readonly i18n = inject(I18nService);
  readonly statusLabels = runStatusLabels;

  readonly recentRuns = computed(() => (this.recurring.runsQuery.data() ?? []).slice(0, 8));
  readonly rows = computed(() =>
    (this.recurring.rulesQuery.data() ?? []).map((rule) => {
      const template = readTemplate(rule);
      const category = this.categories.find(template?.transaction?.categoryId);
      const account = this.accounts.accounts().find((item) => item.id === template?.transaction?.accountId);
      const ended = !!rule.endDate && rule.nextRunAt > rule.endDate;
      const next = ended
        ? this.i18n.t('Ended')
        : this.i18n.t('Next: {date}', { date: this.formatter.date(rule.nextRunAt) });
      return {
        rule,
        template,
        icon: category?.icon ?? (template?.kind === 'INVOICE' ? 'description' : 'swap_horiz'),
        color: category?.color,
        details: [next, this.i18n.t(frequencyLabels[rule.frequency]), account?.name ?? template?.invoice?.customerName]
          .filter(Boolean)
          .join(' · ')
      };
    })
  );

  async edit(rule?: RecurringRule): Promise<void> {
    if (await this.dialogs.open(RecurringRuleDialogComponent, { rule })) this.notify.show('Recurring entry saved');
  }

  async togglePause(rule: RecurringRule): Promise<void> {
    const change = rule.isPaused ? this.recurring.resumeRuleMutation : this.recurring.pauseRuleMutation;
    await this.notify.run(() => change.mutateAsync(rule.id), rule.isPaused ? 'Resumed' : 'Paused');
  }

  async runNow(rule: RecurringRule): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Add “{name}” now?', { name: rule.name }),
      message: this.i18n.t('The entry planned for {date} is added now, and the next date moves on.', {
        date: this.formatter.date(rule.nextRunAt)
      }),
      action: this.i18n.t('Add now')
    });
    if (!confirmed) return;
    try {
      const updated = await this.recurring.runNowMutation.mutateAsync(rule.id);
      const run = updated.recentRuns[0];
      this.notify.show(run?.status === 'SUCCESS' ? 'Entry added' : (run?.message ?? 'The entry was not added'));
    } catch (error) {
      this.notify.failed(error);
    }
  }

  async remove(rule: RecurringRule): Promise<void> {
    const confirmed = await this.dialogs.confirm({
      title: this.i18n.t('Delete “{name}”?', { name: rule.name }),
      message: this.i18n.t('Nothing new is added. Entries that already exist stay.'),
      action: this.i18n.t('Delete')
    });
    if (confirmed) {
      await this.notify.run(() => this.recurring.deleteRuleMutation.mutateAsync(rule.id), 'Recurring entry deleted');
    }
  }
}
