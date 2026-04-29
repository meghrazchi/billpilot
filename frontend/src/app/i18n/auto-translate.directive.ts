import { AfterViewInit, Directive, ElementRef, OnDestroy, effect, inject } from '@angular/core';
import { I18nService } from './i18n.service';

@Directive({
  selector: '[appAutoTranslate]',
  standalone: true
})
export class AutoTranslateDirective implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nService);
  private readonly originals = new WeakMap<Text, string>();
  private readonly attrOriginals = new WeakMap<HTMLElement, Map<string, string>>();
  private observer?: MutationObserver;
  private readonly languageEffect = effect(() => {
    this.i18n.language();
    queueMicrotask(() => this.translateTree(this.rootElement()));
  });

  ngAfterViewInit(): void {
    const root = this.rootElement();
    this.translateTree(root);
    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => this.translateNode(node));
        }
      }
    });
    this.observer.observe(root, { childList: true, subtree: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.languageEffect.destroy();
  }

  private translateTree(root: HTMLElement): void {
    this.translateNode(root);
  }

  private rootElement(): HTMLElement {
    return document.body ?? this.host.nativeElement;
  }

  private translateNode(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      this.translateTextNode(node as Text);
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    this.translateAttributes(node);
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      this.translateTextNode(current as Text);
      current = walker.nextNode();
    }
  }

  private translateTextNode(node: Text): void {
    if (!node.parentElement) return;
    const tagName = node.parentElement.tagName;
    if (tagName === 'SCRIPT' || tagName === 'STYLE') return;
    const raw = node.nodeValue ?? '';
    if (!raw.trim()) return;
    const original = this.originals.get(node) ?? raw;
    if (!this.originals.has(node)) {
      this.originals.set(node, original);
    }
    const translated = this.i18n.translateLiteral(original.trim());
    const leading = raw.match(/^\s*/)?.[0] ?? '';
    const trailing = raw.match(/\s*$/)?.[0] ?? '';
    node.nodeValue = `${leading}${translated}${trailing}`;
  }

  private translateAttributes(element: HTMLElement): void {
    const attributeNames = ['placeholder', 'title', 'aria-label'];
    let stored = this.attrOriginals.get(element);
    if (!stored) {
      stored = new Map<string, string>();
      this.attrOriginals.set(element, stored);
    }
    for (const attributeName of attributeNames) {
      const current = element.getAttribute(attributeName);
      if (!current) continue;
      const original = stored.get(attributeName) ?? current;
      stored.set(attributeName, original);
      element.setAttribute(attributeName, this.i18n.translateLiteral(original));
    }
  }
}
