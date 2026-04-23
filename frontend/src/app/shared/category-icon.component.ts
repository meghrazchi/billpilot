import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-category-icon',
  template: `<span [class]="cssClass()" [style.background]="background()" [style.color]="color()"><span></span></span>`,
  styles: [`
    .category-icon {
      width: var(--category-icon-size, 34px);
      height: var(--category-icon-size, 34px);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      position: relative;
      flex: 0 0 auto;
    }

    .category-icon > span,
    .category-icon > span::before,
    .category-icon > span::after {
      box-sizing: border-box;
      display: block;
    }

    .category-icon > span {
      position: relative;
      color: currentColor;
    }

    .icon-payments > span,
    .icon-wallet > span {
      width: 19px;
      height: 13px;
      border-radius: 3px;
      background: currentColor;
    }

    .icon-payments > span::before {
      content: '';
      position: absolute;
      inset: 4px 6px;
      border-radius: 50%;
      background: rgba(255,255,255,.75);
    }

    .icon-wallet > span::before {
      content: '';
      position: absolute;
      right: 0;
      top: 4px;
      width: 8px;
      height: 6px;
      border-radius: 3px 0 0 3px;
      background: rgba(255,255,255,.72);
    }

    .icon-work > span {
      width: 18px;
      height: 13px;
      border: 2px solid currentColor;
      border-radius: 2px;
    }

    .icon-work > span::before {
      content: '';
      position: absolute;
      left: 5px;
      top: -6px;
      width: 8px;
      height: 6px;
      border: 2px solid currentColor;
      border-bottom: 0;
      border-radius: 3px 3px 0 0;
    }

    .icon-home > span {
      width: 16px;
      height: 13px;
      border-radius: 2px;
      background: currentColor;
    }

    .icon-home > span::before {
      content: '';
      position: absolute;
      left: 1px;
      top: -7px;
      width: 14px;
      height: 14px;
      background: currentColor;
      transform: rotate(45deg);
    }

    .icon-shopping > span {
      width: 17px;
      height: 14px;
      border: 2px solid currentColor;
      border-radius: 2px;
    }

    .icon-shopping > span::before {
      content: '';
      position: absolute;
      left: 4px;
      top: -6px;
      width: 7px;
      height: 6px;
      border: 2px solid currentColor;
      border-bottom: 0;
      border-radius: 5px 5px 0 0;
    }

    .icon-car > span {
      width: 20px;
      height: 10px;
      border-radius: 3px;
      background: currentColor;
    }

    .icon-car > span::before,
    .icon-car > span::after {
      content: '';
      position: absolute;
      bottom: -4px;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: currentColor;
    }

    .icon-car > span::before { left: 2px; }
    .icon-car > span::after { right: 2px; }

    .icon-fuel > span {
      width: 13px;
      height: 18px;
      border: 2px solid currentColor;
      border-radius: 3px;
    }

    .icon-fuel > span::before {
      content: '';
      position: absolute;
      left: 2px;
      right: 2px;
      top: 3px;
      height: 4px;
      background: currentColor;
    }

    .icon-fuel > span::after {
      content: '';
      position: absolute;
      right: -7px;
      top: 3px;
      width: 7px;
      height: 10px;
      border: 2px solid currentColor;
      border-left: 0;
      border-bottom: 0;
      border-radius: 0 5px 0 0;
    }

    .icon-bolt > span {
      width: 11px;
      height: 20px;
      background: currentColor;
      clip-path: polygon(58% 0, 5% 55%, 45% 55%, 30% 100%, 95% 42%, 55% 42%);
    }

    .icon-movie > span {
      width: 19px;
      height: 15px;
      border: 2px solid currentColor;
      border-radius: 3px;
    }

    .icon-movie > span::before {
      content: '';
      position: absolute;
      inset: 3px;
      border-left: 2px solid currentColor;
      border-right: 2px solid currentColor;
    }

    .icon-dining > span {
      width: 18px;
      height: 20px;
    }

    .icon-dining > span::before,
    .icon-dining > span::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      background: currentColor;
    }

    .icon-dining > span::before {
      left: 3px;
      width: 4px;
      border-radius: 2px 2px 6px 6px;
      box-shadow: 6px 0 0 -1px currentColor;
    }

    .icon-dining > span::after {
      right: 3px;
      width: 3px;
      border-radius: 6px;
    }

    .icon-medical > span {
      width: 18px;
      height: 18px;
      background: currentColor;
      clip-path: polygon(35% 0,65% 0,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0 65%,0 35%,35% 35%);
    }

    .icon-trend > span {
      width: 18px;
      height: 12px;
      border-left: 2px solid currentColor;
      border-bottom: 2px solid currentColor;
    }

    .icon-trend > span::before {
      content: '';
      position: absolute;
      right: -1px;
      top: 0;
      width: 14px;
      height: 8px;
      border-top: 3px solid currentColor;
      border-right: 3px solid currentColor;
      transform: skew(-25deg);
    }

    .icon-undo > span {
      width: 18px;
      height: 14px;
      border: 3px solid currentColor;
      border-left-color: transparent;
      border-radius: 50%;
    }

    .icon-percent > span {
      width: 20px;
      height: 20px;
    }

    .icon-percent > span::before {
      content: '%';
      position: absolute;
      inset: -2px 0 0;
      color: currentColor;
      font-size: 18px;
      font-weight: 900;
      line-height: 1;
    }

    .icon-wifi > span {
      width: 20px;
      height: 14px;
      border-top: 3px solid currentColor;
      border-radius: 50% 50% 0 0;
    }

    .icon-wifi > span::before {
      content: '';
      position: absolute;
      left: 5px;
      top: 5px;
      width: 10px;
      height: 8px;
      border-top: 3px solid currentColor;
      border-radius: 50% 50% 0 0;
    }

    .icon-phone > span {
      width: 12px;
      height: 20px;
      border: 2px solid currentColor;
      border-radius: 3px;
    }

    .icon-shield > span {
      width: 17px;
      height: 20px;
      background: currentColor;
      clip-path: polygon(50% 0,92% 18%,82% 76%,50% 100%,18% 76%,8% 18%);
    }

    .icon-school > span {
      width: 20px;
      height: 14px;
      background: currentColor;
      clip-path: polygon(50% 0,100% 28%,50% 56%,0 28%);
    }

    .icon-flight > span {
      width: 20px;
      height: 20px;
      background: currentColor;
      clip-path: polygon(48% 0,62% 0,62% 42%,100% 58%,100% 72%,62% 65%,62% 100%,48% 100%,48% 65%,10% 72%,10% 58%,48% 42%);
    }

    .icon-gift > span {
      width: 18px;
      height: 15px;
      background: currentColor;
      border-radius: 2px;
    }

    .icon-gift > span::before {
      content: '';
      position: absolute;
      left: -1px;
      right: -1px;
      top: 4px;
      height: 2px;
      background: rgba(255,255,255,.75);
    }

    .icon-gift > span::after {
      content: '';
      position: absolute;
      left: 7px;
      top: -4px;
      width: 4px;
      height: 19px;
      background: rgba(255,255,255,.75);
    }

    .icon-pets > span {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: currentColor;
      margin-top: 8px;
    }

    .icon-pets > span::before {
      content: '';
      position: absolute;
      left: -6px;
      top: -7px;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 7px -4px 0 currentColor, 14px 0 0 currentColor;
    }

    .icon-care > span {
      width: 18px;
      height: 18px;
      background: currentColor;
      clip-path: polygon(50% 0,62% 32%,96% 35%,69% 55%,79% 90%,50% 70%,21% 90%,31% 55%,4% 35%,38% 32%);
    }

    .icon-receipt > span {
      width: 16px;
      height: 20px;
      border: 2px solid currentColor;
      border-radius: 2px;
    }

    .icon-receipt > span::before {
      content: '';
      position: absolute;
      left: 3px;
      right: 3px;
      top: 5px;
      height: 2px;
      background: currentColor;
      box-shadow: 0 5px 0 currentColor;
    }
  `]
})
export class CategoryIconComponent {
  readonly icon = input<string | null>(null);
  readonly color = input<string | null>(null);
  readonly isDefault = input<boolean | null>(true);

  readonly iconClass = computed(() => this.isDefault() === false ? 'icon-wallet' : this.mapIcon(this.icon()));
  readonly cssClass = computed(() => `category-icon ${this.iconClass()}`);
  readonly background = computed(() => `${this.color() ?? '#003366'}1f`);

  private mapIcon(icon: string | null): string {
    switch (icon) {
      case 'payments':
        return 'icon-payments';
      case 'work':
        return 'icon-work';
      case 'home':
      case 'real_estate_agent':
        return 'icon-home';
      case 'shopping_cart':
      case 'shopping_bag':
        return 'icon-shopping';
      case 'restaurant':
        return 'icon-dining';
      case 'redeem':
        return 'icon-gift';
      case 'spa':
        return 'icon-care';
      case 'local_gas_station':
        return 'icon-fuel';
      case 'directions_car':
        return 'icon-car';
      case 'bolt':
        return 'icon-bolt';
      case 'movie':
      case 'subscriptions':
        return 'icon-movie';
      case 'medical_services':
        return 'icon-medical';
      case 'pets':
        return 'icon-pets';
      case 'trending_up':
        return 'icon-trend';
      case 'undo':
        return 'icon-undo';
      case 'percent':
        return 'icon-percent';
      case 'wifi':
        return 'icon-wifi';
      case 'smartphone':
        return 'icon-phone';
      case 'shield':
        return 'icon-shield';
      case 'school':
        return 'icon-school';
      case 'flight':
        return 'icon-flight';
      case 'receipt_long':
        return 'icon-receipt';
      default:
        return 'icon-wallet';
    }
  }
}
