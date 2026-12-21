import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject } from '@angular/core';

import { PermissionService } from '../../../../../core/auth/permission.service';
import { ESTADO } from '../../../../../core/models/documento.model';
import { SolicitudesFacadeService } from '../../../../../core/state/solicitudes-facade.service';
import { SolicitudesStateService } from '../../../../../core/state/solicitudes-state.service';
import { DocumentsRecordsPageComponent } from '../../../../../shared/components/documents-records-page/documents-records-page.component';
import type { DocumentsQuery, DocumentsRecordsConfig, DocumentsRecordsRow } from '../../../../../shared/types/documents-records.types';
import { createNewDocumentIdsSignal } from '../../../../../shared/utils/new-document-ids.util';
import { MODIFICACION_APM_DOCUMENTS_CONFIG } from '../../config/modificacion-apm-documents.config';
import { REQUEST_ROUTE } from '../../config/modificacion-apm.rutas';
import { CODIGO_DOCUMENTO, TIPO_ACCION, TIPO_ACCION_LABEL } from '../../models/modificacion-apm.model';

/** Entidad que muestra la tabla de documentos (según el diseño). */
const ENTIDAD_ETIQUETA = '1.1.1.1.0009 - Ministerio de Economía y Finanzas';

/** Correlativo corto del documento para la tabla (PMA-SRMA-00006-… → 0006). */
function numeroCorto(numero: string | null | undefined): string {
  if (!numero) return '—';
  const grupo = numero.match(/-(\d{4,})-/);
  return grupo ? String(Number(grupo[1])).padStart(4, '0') : numero;
}

/**
 * «Documentos y registros» del proceso «Modificación de la APM». La pantalla entera la arma
 * `siaf-documents-records-page`: esta página solo carga la bandeja (documentos SRMA) y la pasa como filas. El proceso
 * no genera registros aparte, así que la pestaña Registros va vacía.
 */
@Component({
  selector: 'siaf-modificacion-apm-documents',
  standalone: true,
  imports: [DocumentsRecordsPageComponent],
  template: `
    <siaf-documents-records-page
      [config]="pageConfig()"
      [loading]="cargando()"
      (documentsQueryChange)="onDocumentsQuery($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModificacionApmDocumentsComponent implements OnInit {
  private readonly solicitudesState = inject(SolicitudesStateService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly permissions = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nuevos = createNewDocumentIdsSignal();

  readonly cargando = computed(() => false);

  ngOnInit(): void {
    // Bandeja según el rol (el aprobador además refresca cada 30 s). La paginación la resuelve el backend simulado.
    this.solicitudesFacade.iniciarBandeja(this.permissions.currentRole(), this.destroyRef, [CODIGO_DOCUMENTO], { page: 1, limit: 10 });
  }

  /** Búsqueda y paginación de la pestaña Documentos (Enter, lupa o cambio de página). */
  onDocumentsQuery(q: DocumentsQuery): void {
    const query = { search: q.search, page: q.page, limit: q.limit };
    if (this.permissions.currentRole() === 'approver') this.solicitudesFacade.cargarBandejaAprobador([CODIGO_DOCUMENTO], query);
    else this.solicitudesFacade.cargarBandejaCreador([CODIGO_DOCUMENTO], query);
  }

  readonly pageConfig = computed((): DocumentsRecordsConfig => {
    const solicitudes = this.permissions.currentRole() === 'approver'
      ? this.solicitudesState.bandejaAprobador()
      : this.solicitudesState.bandejaCreador();
    const nuevos = this.nuevos();

    const documentRows: DocumentsRecordsRow[] = solicitudes.map((s) => {
      const verificado = [...s.historial].reverse().find((h) => h.estado === ESTADO.VERIFICADO);
      const aprobado = [...s.historial].reverse().find((h) => h.estado === ESTADO.APROBADO);
      return {
        document: s.tipoDocumento,
        documentId: s.id,
        isNew: nuevos.has(s.id),
        // El diseño muestra el correlativo corto del documento (0006), no el número formal completo.
        number: numeroCorto(s.numero),
        actionType: s.tipoAccion === TIPO_ACCION ? TIPO_ACCION_LABEL : s.tipoAccion,
        // El proceso usa «Aceptado» (no «Aprobado») para el documento aprobado, como en el diseño.
        status: s.estado === ESTADO.APROBADO ? 'Aceptado' : s.estado,
        system: 'Presupuesto',
        date: s.fecha,
        entity: ENTIDAD_ETIQUETA,
        creator: s.creador,
        subject: s.justificacion,
        requesterArea: s.unidad,
        evaluationDate: verificado?.fecha ?? '—',
        evaluationUser: verificado?.usuario ?? '—',
        approvalDate: aprobado?.fecha ?? '—',
        approvalUser: aprobado?.usuario ?? '—',
        linkRoute: `${REQUEST_ROUTE}/${s.id}`,
      };
    });

    return {
      ...MODIFICACION_APM_DOCUMENTS_CONFIG,
      documentRows,
      recordRows: [],
      serverQuery: { total: this.solicitudesState.bandejaTotal() },
    };
  });
}
