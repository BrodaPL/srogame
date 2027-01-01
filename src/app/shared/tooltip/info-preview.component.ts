import {
  Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewChild, inject
} from '@angular/core';
import { TooltipService } from './tooltip.service';

let nextPreviewId = 0;

/** A separate action for reading a hint, including when its command is disabled. */
@Component({
  selector: 'app-info-preview',
  template: `
    <button #trigger type="button" class="info-trigger" [attr.aria-label]="label"
      [attr.popovertarget]="id" [attr.aria-describedby]="id" [attr.aria-expanded]="open"
      (pointerenter)="hover($event)" (pointerleave)="leave()"
      (click)="toggle($event)">
      <span aria-hidden="true">i</span>
    </button>
    <div #panel popover="auto" [id]="id" class="info-panel"
      (toggle)="syncState()" (click)="$event.stopPropagation()">{{ text }}</div>
  `,
  styles: `
    :host { display: inline-flex; vertical-align: middle; }
    .info-trigger {
      display: grid; place-items: center; padding: 0; cursor: help;
      width: 36px; height: 36px; border: 0; background: transparent;
      color: #a4c6de; border-radius: 8px;
    }
    .info-trigger span {
      border: 1.5px solid currentColor; border-radius: 50%;
      width: 17px; height: 17px; font: bold 13px/15px Georgia, serif;
    }
    .info-trigger:is(:hover, :focus-visible, [aria-expanded=true]) {
      background: #6cd2fe18; color: #83e1ff;
    }
    .info-panel {
      position: fixed; inset: auto; margin: 0; padding: 12px 15px;
      width: max-content; max-width: min(24rem, 100vw - 20px);
      max-height: min(60dvh, 30rem); overflow: auto; overscroll-behavior: contain;
      background: #101c29; border: 1px solid #49718a; border-radius: 10px;
      box-shadow: 0 12px 36px #0009; color: #e7f2ff; text-align: left;
      white-space: pre-line; overflow-wrap: anywhere; text-transform: none;
      letter-spacing: normal; font: 400 14px/1.6 var(--font-sans), sans-serif;
    }
    .info-panel::first-line { color: #96e5ff; font-weight: 700; }
  `
})
export class InfoPreviewComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) label = '';
  @Input({ required: true }) text = '';
  @Input() context: unknown;
  @ViewChild('panel', { static: true }) panel!: ElementRef<HTMLElement>;
  @ViewChild('trigger', { static: true }) trigger!: ElementRef<HTMLButtonElement>;
  protected readonly id = 'info-preview-' + ++nextPreviewId;
  protected open = false;
  private readonly tooltip = inject(TooltipService);

  protected hover(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.tooltip.show(this.text, this.trigger.nativeElement);
    }
  }

  protected leave(): void {
    this.tooltip.hideFor(this.trigger.nativeElement);
  }

  protected toggle(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.tooltip.hide();
    const panel = this.panel.nativeElement;
    panel.togglePopover();
    this.syncState();
    if (!this.open) return;

    const rect = this.trigger.nativeElement.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const left = rect.right - panel.offsetWidth;
    const top = rect.bottom + panel.offsetHeight + 16 <= clientHeight
      ? rect.bottom + 6 : rect.top - panel.offsetHeight - 6;
    panel.style.left = Math.max(10, Math.min(left, clientWidth - panel.offsetWidth - 10)) + 'px';
    panel.style.top = Math.max(10, top) + 'px';
  }

  protected syncState(): void {
    this.open = this.panel.nativeElement.matches(':popover-open');
  }

  ngOnChanges(): void {
    this.close();
    if (this.trigger) this.leave();
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  protected close(): void {
    if (this.open) this.panel.nativeElement.hidePopover();
  }

  ngOnDestroy(): void {
    this.leave();
  }
}
