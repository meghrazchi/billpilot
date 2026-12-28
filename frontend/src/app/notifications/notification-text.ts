import { I18nService } from '../i18n/i18n.service';
import { Formatter } from '../shared/format';
import { AppNotification } from './notification.models';

export interface NotificationView {
  title: string;
  detail: string;
  icon: string;
  color: string;
  link: string[];
}

const warn = '#8a5300';
const bad = '#b42318';

/** Says what happened, and where a click leads. */
export function describeNotification(item: AppNotification, i18n: I18nService, format: Formatter): NotificationView {
  const name = item.label;
  switch (item.kind) {
    case 'BUDGET':
      return {
        title: item.data.over ? i18n.t('{name} is over budget', { name }) : i18n.t('{name} is close to its limit', { name }),
        detail: i18n.t('{percent} of the budget used', { percent: format.percent(item.data.percent) }),
        icon: 'donut_large',
        color: item.data.over ? bad : warn,
        link: ['/budgets']
      };
    case 'INVOICE_OVERDUE':
      return {
        title: i18n.t('Invoice for {name} is overdue', { name }),
        detail: i18n.t('{amount} was due on {date}', {
          amount: format.money(item.data.amount, item.data.currency), date: format.date(item.data.date)
        }),
        icon: 'request_quote',
        color: bad,
        link: ['/invoices', item.subjectId]
      };
    case 'BILL_DUE': {
      const { amount, currency, date } = item.data;
      return {
        title: i18n.t('{name} is coming up', { name }),
        detail: i18n.t('{amount} on {date}', {
          amount: currency ? format.money(amount, currency) : format.decimal(amount), date: format.date(date)
        }),
        icon: 'event',
        color: '',
        link: ['/recurring']
      };
    }
    case 'RULE_FAILED':
      return {
        title: i18n.t('{name} could not be booked', { name }),
        detail: i18n.t(item.data.reason),
        icon: 'error_outline',
        color: bad,
        link: ['/recurring']
      };
  }
}
