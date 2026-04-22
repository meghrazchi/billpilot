import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AccountService } from '../accounts/account.service';
import { CategoryService } from '../categories/category.service';
import { RecurringRule } from './recurring.models';
import { RecurringRuleDialogComponent } from './recurring-rule-dialog.component';
import { RecurringService } from './recurring.service';

@Component({
  selector: 'app-recurring-rules-page',
  imports: [DatePipe, MatButtonModule, MatCardModule, MatChipsModule, MatDialogModule],
  template: `
    <section class="page-shell">
      <div class="recurring-layout">
        <header class="recurring-header">
          <div>
            <span class="section-label">Automation</span>
            <h1>Recurring rules</h1>
          </div>
          <button mat-flat-button type="button" (click)="openCreate()">Create rule</button>
        </header>

        <div class="rules-grid">
          @for (rule of recurringService.rulesQuery.data() ?? []; track rule.id) {
            <mat-card appearance="outlined" [class.paused]="rule.isPaused">
              <mat-card-header>
                <mat-card-title>{{ rule.name }}</mat-card-title>
                <mat-card-subtitle>
                  {{ rule.targetType }} · {{ rule.frequency }} · next {{ rule.nextRunAt | date:'MMM d, y' }}
                </mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                <div class="chip-row">
                  <mat-chip>{{ rule.isPaused ? 'PAUSED' : 'ACTIVE' }}</mat-chip>
                  @if (rule.endDate) {
                    <mat-chip>Ends {{ rule.endDate | date:'MMM d, y' }}</mat-chip>
                  }
                  @if (rule.lastError) {
                    <mat-chip>ERROR</mat-chip>
                  }
                </div>

                <p class="template">{{ rule.templateData }}</p>

                @if (rule.recentRuns.length > 0) {
                  <p class="section-label">Generation logs</p>
                  <div class="run-list">
                    @for (run of rule.recentRuns; track run.id) {
                      <div>
                        <strong>{{ run.status }}</strong>
                        <span>{{ run.message }} · {{ run.runAt | date:'MMM d, h:mm a' }}</span>
                      </div>
                    }
                  </div>
                }
              </mat-card-content>
              <mat-card-actions align="end">
                <button mat-button type="button" (click)="openEdit(rule)">Edit</button>
                @if (rule.isPaused) {
                  <button mat-button type="button" (click)="recurringService.resumeRuleMutation.mutate(rule.id)">Resume</button>
                } @else {
                  <button mat-button type="button" (click)="recurringService.pauseRuleMutation.mutate(rule.id)">Pause</button>
                }
                <button mat-flat-button type="button" (click)="recurringService.runNowMutation.mutate(rule.id)">Run now</button>
              </mat-card-actions>
            </mat-card>
          } @empty {
            <mat-card appearance="outlined">
              <mat-card-content>
                <p>No recurring rules yet.</p>
              </mat-card-content>
            </mat-card>
          }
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

      .recurring-header {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        align-items: center;
        margin-bottom: 18px;
      }

      h1 {
        margin: 2px 0 0;
      }

      .rules-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      mat-card.paused {
        opacity: 0.72;
      }

      .chip-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }

      .template {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        color: #475569;
        font-family: monospace;
        font-size: 0.8rem;
        overflow-wrap: anywhere;
        padding: 10px;
      }

      .run-list {
        display: grid;
        gap: 8px;
      }

      .run-list span {
        color: #64748b;
        display: block;
        font-size: 0.82rem;
      }

      @media (max-width: 860px) {
        .recurring-header {
          align-items: stretch;
          flex-direction: column;
        }

        .rules-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class RecurringRulesPageComponent {
  readonly recurringService = inject(RecurringService);
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly dialog = inject(MatDialog);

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
}
