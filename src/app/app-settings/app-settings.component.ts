import { Component, OnInit } from '@angular/core';
import Swal from 'sweetalert2';
import { ApiService } from '../service/api.service';
import { AppComponent } from '../app.component';

/** One row of GET /settings/appsettings. */
export interface AppSetting {
  settingKey: string;
  module: string;
  title: string;
  description: string;
  type: 'boolean';
  value: boolean;
  defaultValue: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

/**
 * Masters > Settings — global ON/OFF switches stored in M_APP_SETTINGS (sql/AppSettings_Schema.sql).
 * e.g. RACK_STORE_TAG_VALIDATION: ON = the HHT Rack Store rejects a label already stored in a rack;
 * OFF = every scanned label is accepted and its qty added. Takes effect on the next scan, no app restart.
 */
@Component({
  selector: 'app-app-settings',
  templateUrl: './app-settings.component.html',
  styleUrls: ['./app-settings.component.css']
})
export class AppSettingsComponent implements OnInit {
  settings: AppSetting[] = [];
  loading = false;
  savingKey: string | null = null;

  constructor(private apiservice: ApiService, private appComponent: AppComponent) { }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.apiservice.getAppSettings().subscribe((res: any) => {
      this.loading = false;
      if (res && res.success) {
        this.settings = res.data || [];
      } else {
        Swal.fire({ icon: 'error', title: 'Unable to load settings', text: res?.message || 'Something went wrong.' });
      }
    }, (err: any) => {
      this.loading = false;
      Swal.fire({ icon: 'error', title: 'Unable to load settings', text: err?.error?.message || 'Please check your connection.' });
    });
  }

  async toggle(setting: AppSetting, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const newValue = input.checked;
    // Keep the switch where it was until the change is confirmed and saved.
    input.checked = setting.value;
    if (this.savingKey) {
      return;
    }

    const result = await Swal.fire({
      icon: 'warning',
      title: `Turn ${newValue ? 'ON' : 'OFF'}?`,
      text: `${setting.title} will be turned ${newValue ? 'ON' : 'OFF'} for all warehouses and devices.`,
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: `Yes, turn ${newValue ? 'ON' : 'OFF'}`
    });
    if (!result.isConfirmed) {
      return;
    }

    this.savingKey = setting.settingKey;
    this.apiservice.updateAppSetting({ settingKey: setting.settingKey, value: newValue }).subscribe((res: any) => {
      this.savingKey = null;
      if (res && res.success) {
        this.settings = this.settings.map((s) => s.settingKey === setting.settingKey ? res.data : s);
        Swal.fire({ icon: 'success', title: res.message, showConfirmButton: false, timer: 1500 });
      } else {
        Swal.fire({ icon: 'error', title: 'Not saved', text: res?.message || 'Something went wrong.' });
      }
    }, (err: any) => {
      this.savingKey = null;
      Swal.fire({ icon: 'error', title: 'Not saved', text: err?.error?.message || 'Please check your connection.' });
    });
  }
}
