import { Pipe, PipeTransform } from '@angular/core';
import { SearchSelectOption } from './search-select.component';

/**
 * Maps an array into options for <app-search-select>.
 *   warehouses | selectOptions:'warehouseCode':'{warehouseName} ({warehouseCode})'
 *   rows | selectOptions:'rowCode'            (label defaults to the value key)
 *   ['A','B'] | selectOptions                 (primitive arrays: value = label = item)
 * Pure, so it only re-maps when the source array reference changes.
 */
@Pipe({ name: 'selectOptions' })
export class SelectOptionsPipe implements PipeTransform {
  transform(items: any[] | null | undefined, valueKey?: string, label?: string): SearchSelectOption[] {
    if (!Array.isArray(items)) return [];
    return items.map((item) => {
      if (item === null || typeof item !== 'object') return { value: item, label: String(item ?? '') };
      const value = valueKey ? item[valueKey] : item;
      let text: string;
      if (!label) text = String(valueKey ? item[valueKey] ?? '' : item);
      else if (label.includes('{')) text = label.replace(/\{(\w+)\}/g, (_, k) => String(item[k] ?? ''));
      else text = String(item[label] ?? '');
      return { value, label: text };
    });
  }
}
