import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AboutComponent } from './about/about.component';
import { HomeComponent } from './home/home.component';
import { LoginComponent } from './login/login.component';
import { InventoryListComponent } from './inventory-list/inventory-list.component';
import { UserlogComponent } from './userlog/userlog.component';
import { MainpageComponent } from './mainpage/mainpage.component';
import { UserControlComponent } from './main/user-control/user-control.component';
import { ItemComponent } from './item/item.component';
import { TableConfigComponent } from './table-config/table-config.component';
import { PrebinningApprovalComponent } from './prebinning-approval/prebinning-approval.component';
import { PrebinningStatusComponent } from './prebinning-status/prebinning-status.component';
import { UserEntryLogComponent } from './user-entry-log/user-entry-log.component';
import { AuthGuard } from './auth.guard';
import { BinwisePrebininningActionComponent } from './binwise-prebininning-action/binwise-prebininning-action.component';
import { GrnPushingComponent } from './grn-pushing/grn-pushing.component';
import { LabelPrintComponent } from './label-print/label-print.component';
import { RackLabelPrintComponent } from './rack-label-print/rack-label-print.component';
import { LocationMasterComponent } from './location-master/location-master.component';
import { PreBinningReportComponent } from './pre-binning-report/pre-binning-report.component';
import { PalletMappingReportComponent } from './pallet-mapping-report/pallet-mapping-report.component';
import { LocationMappingReportComponent } from './location-mapping-report/location-mapping-report.component';
import { InventoryDetailsReportComponent } from './inventory-details-report/inventory-details-report.component';
import { WarehouseStockReportComponent } from './warehouse-stock-report/warehouse-stock-report.component';
import { RackInventoryComponent } from './rack-inventory/rack-inventory.component';
import { RackManagementReportComponent } from './rack-management-report/rack-management-report.component';
import { AppSettingsComponent } from './app-settings/app-settings.component';
import { PickListComponent } from './pick-list/pick-list.component';
import { PickListDetailComponent } from './pick-list/pick-list-detail/pick-list-detail.component';
import { StockTransferComponent } from './stock-transfer/stock-transfer.component';
import { StockTransferDetailComponent } from './stock-transfer/stock-transfer-detail/stock-transfer-detail.component';

const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'developer', component: TableConfigComponent },
  {
    path: 'mainpage', component: MainpageComponent,  canActivate: [AuthGuard], children: [
        { path: 'home', component: HomeComponent },
        { path: 'about', component: AboutComponent },
        { path: 'user_entry_log', component: UserEntryLogComponent },
        { path: 'userlog', component: UserlogComponent },
        { path: 'inventory_list/:id', component: InventoryListComponent },
        { path: 'operation_binwisePrebinningReject', component: BinwisePrebininningActionComponent},
        { path: 'grn_pushing', component: GrnPushingComponent },
        { path: 'label_print', component: LabelPrintComponent },
        { path: 'rack_label_print', component: RackLabelPrintComponent },
        { path: 'pick_list', component: PickListComponent },
        { path: 'pick_list/:id', component: PickListDetailComponent },
        { path: 'stock_transfer', component: StockTransferComponent },
        { path: 'stock_transfer/:id', component: StockTransferDetailComponent },
        { path: 'prebinning_aaproval', component: PrebinningApprovalComponent },
        { path: 'prebinning_status', component: PrebinningStatusComponent },
        { path: 'user-control', component: UserControlComponent },
        { path: 'item', component: ItemComponent },
        { path: 'LocationMaster', component: LocationMasterComponent },
        { path: 'pre_binning_report', component: PreBinningReportComponent },
        { path: 'pallet_mapping_report', component: PalletMappingReportComponent },
        { path: 'location_mapping_report', component: LocationMappingReportComponent },
        { path: 'inventory_details_report', component: InventoryDetailsReportComponent },
        { path: 'warehouse_stock_report', component: WarehouseStockReportComponent },
        { path: 'rack_inventory', component: RackInventoryComponent },
        { path: 'rack_management_report', component: RackManagementReportComponent },
        { path: 'app_settings', component: AppSettingsComponent },
    ]
  }

];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})


export class AppRoutingModule { }
