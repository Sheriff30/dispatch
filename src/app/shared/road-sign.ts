import { Component } from '@angular/core';

/** The green sign over a motorway. */
@Component({
  selector: 'app-road-sign',
  template: `<ng-content />`,
  host: { class: 'road-sign block rounded-xl p-6 font-display font-bold sm:p-8' },
})
export class RoadSign {}
