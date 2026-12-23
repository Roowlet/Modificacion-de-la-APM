import { ChangeDetectionStrategy, Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { CatalogosApiService, TipoDocumentoResponse } from '../../../../../core/api/catalogos-api.service';
import { SolicitudResponse, SolicitudesApiService } from '../../../../../core/api/solicitudes-api.service';
import { SustentosApiService } from '../../../../../core/api/sustentos-api.service';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';
import { PermissionService } from '../../../../../core/auth/permission.service';
import { ESTADO, MOTIVOS_RECHAZO } from '../../../../../core/models/documento.model';
import { SolicitudesFacadeService } from '../../../../../core/state/solicitudes-facade.service';
import { BreadcrumbItem } from '../../../../../shared/components/breadcrumb/breadcrumb.component';
import { DetailHistoryTabsComponent } from '../../../../../shared/components/detail-history-tabs/detail-history-tabs.component';
import { HistorialSource, buildCurrentComment, buildHistoryEntries } from '../../../../../shared/components/detail-history-tabs/detail-history-tabs.utils';
import { RequestApprovalModalsComponent } from '../../../../../shared/components/request-approval-modals/request-approval-modals.component';
import { SolicitudeFormCardComponent } from '../../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { EstructuraGastosComponent, EstructuraGastosSnapshot } from './estructura-gastos.component';
import { SolicitudeHeaderState } from '../../../../../shared/components/solicitude-header/solicitude-header.component';
import { SolicitudeInfoCardComponent, SolicitudeInfoField } from '../../../../../shared/components/solicitude-info-card/solicitude-info-card.component';
import { SolicitudePageLayoutComponent } from '../../../../../shared/components/solicitude-page-layout/solicitude-page-layout.component';
import { ActionTrackerComponent, ActionTrackerSummary } from '../../../../../shared/ui/action-tracker/action-tracker.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { DocumentSummaryCardComponent } from '../../../../../shared/ui/document-summary-card/document-summary-card.component';
import { FlowStatus } from '../../../../../shared/ui/flow-status-tag/flow-status-tag.component';
import { ReadonlyFieldComponent } from '../../../../../shared/ui/readonly-field/readonly-field.component';
import { SnackbarVariant } from '../../../../../shared/ui/snackbar/snackbar.component';
import { TextAreaControlComponent } from '../../../../../shared/ui/text-area-control/text-area-control.component';
import { UploadSideNavComponent } from '../../../../../shared/ui/upload-side-nav/upload-side-nav.component';
import { UploadedFileCardComponent, UploadedFileInfo } from '../../../../../shared/ui/uploaded-file-card/uploaded-file-card.component';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { crearSnapshotFormulario, identidadArchivo } from '../../../../../shared/utils/form-snapshot.util';
import { MIN_CARACTERES_TEXTO_LIBRE, cumpleMinimoTextoLibre } from '../../../../../shared/utils/texto-libre.util';
import { PROCESS_ID, PROCESS_ROUTE, REQUEST_SEGMENT } from '../../config/modificacion-apm.rutas';
import { CODIGO_DOCUMENTO, NOMBRE_DOCUMENTO, TIPO_ACCION, TIPO_ACCION_LABEL } from '../../models/modificacion-apm.model';

/** Correlativo corto del documento (p. ej. «0001») a partir del número formal; «—» si aún no tiene número. */
function numeroCorto(numero: string | null | undefined): string {
  if (!numero) return '—';
  const grupo = numero.match(/-(\d{4,})-/);
  return grupo ? String(Number(grupo[1])).padStart(4, '0') : numero;
}

/**
 * Solicitud de modificación de la APM (SRMA): página de solicitud sobre la plantilla `siaf-solicitude-page-layout`.
 *
 * A diferencia del proceso de ejemplo de cuentas bancarias, el documento se elabora desde su propia
 * estructura de gastos. El flujo de estados es el genérico del taller.
 *
 * Grabar (se habilita con una fila de la grilla calculada, el detalle de modificación con el mínimo de caracteres
 * y el documento de sustento adjunto —ambos obligatorios—): crear la solicitud → subir el sustento → pasar a
 * ELABORADO (genera el número).
 * El creador edita, verifica o elimina; el aprobador aprueba, observa o rechaza un documento VERIFICADO.
 */
@Component({
  selector: 'siaf-modificacion-apm-request',
  standalone: true,
  imports: [
    ActionTrackerComponent,
    ButtonComponent,
    DetailHistoryTabsComponent,
    DocumentSummaryCardComponent,
    EstructuraGastosComponent,
    ReadonlyFieldComponent,
    RequestApprovalModalsComponent,
    SolicitudeFormCardComponent,
    SolicitudeInfoCardComponent,
    SolicitudePageLayoutComponent,
    TextAreaControlComponent,
    UploadedFileCardComponent,
    UploadSideNavComponent,
  ],
  templateUrl: './modificacion-apm-request.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModificacionApmRequestComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly currentUser = inject(CurrentUserService);
  private readonly permissions = inject(PermissionService);
  private readonly catalogosApi = inject(CatalogosApiService);
  private readonly solicitudesApi = inject(SolicitudesApiService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly sustentosApi = inject(SustentosApiService);

  readonly heading = NOMBRE_DOCUMENTO;
  readonly secondaryText = TIPO_ACCION_LABEL;
  readonly breadcrumbs: BreadcrumbItem[] = buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE, NOMBRE_DOCUMENTO);
  readonly minCaracteresTexto = MIN_CARACTERES_TEXTO_LIBRE;

  private solicitudId: string | null = null;
  private tiposDocumento: TipoDocumentoResponse[] = [];

  // ── Estado del documento ──────────────────────────────────────────
  private readonly solicitud = signal<SolicitudResponse | null>(null);
  readonly estado = computed(() => (this.solicitud()?.estado ?? 'NUEVO').toUpperCase());
  readonly editando = signal(false);
  readonly cargando = signal(false);
  readonly saving = signal(false);

  readonly headerRole = computed<'creator' | 'evaluador' | 'approver'>(() => {
    const rol = this.permissions.currentRole();
    if (rol === 'approver') return 'approver';
    if (rol === 'evaluador') return 'evaluador';
    return 'creator';
  });

  // ── Modo de la grilla según el rol ────────────────────────────────
  /** Las columnas de evaluación se muestran para el evaluador y el aprobador (no para el creador). */
  readonly mostrarEvaluacion = computed(() => this.headerRole() !== 'creator');
  /** El evaluador registra su evaluación solo mientras el documento está verificado. */
  readonly evaluacionEditable = computed(() => this.headerRole() === 'evaluador' && this.estado() === 'VERIFICADO');
  /** Las columnas de aceptación se muestran solo para el aprobador. */
  readonly mostrarAceptacion = computed(() => this.headerRole() === 'approver');
  /** El aprobador registra su aceptación solo mientras el documento está validado por el evaluador. */
  readonly aceptacionEditable = computed(() => this.headerRole() === 'approver' && this.estado() === 'VALIDADO');
  readonly elaborado = computed(() => this.estado() !== 'NUEVO');
  readonly soloLectura = computed(() => this.elaborado() && !this.editando());
  /**
   * Solo el creador edita las columnas de la entidad (clasificación, tipo y ajuste), y únicamente mientras el
   * documento no es solo lectura: al grabar queda bloqueado hasta pulsar «Editar».
   */
  readonly creadorEditable = computed(() => this.headerRole() === 'creator' && !this.soloLectura());
  readonly puedeVerificar = computed(() => ['ELABORADO', 'OBSERVADO'].includes(this.estado()));
  readonly numeroDocumento = computed(() => this.solicitud()?.numero ?? '');
  /** Correlativo corto del documento (p. ej. «0001»), como lo muestra el diseño en la cabecera y la lista. */
  readonly numeroDocumentoCorto = computed(() => numeroCorto(this.solicitud()?.numero));

  readonly headerState = computed<SolicitudeHeaderState>(() => {
    if (this.editando()) return 'edit';
    switch (this.estado()) {
      case 'APROBADO': return 'approved';
      case 'OBSERVADO': return 'observed';
      case 'RECHAZADO': return 'rejected';
      case 'VERIFICADO': return 'verified';
      case 'VALIDADO': return 'validated';
      case 'ELIMINADO': return 'deleted';
      case 'ELABORADO': return 'elaborated';
      default: return 'new';
    }
  });

  readonly estadoDocumento = computed<FlowStatus>(() => {
    const etiquetas: Record<string, FlowStatus> = {
      APROBADO: ESTADO.APROBADO,
      OBSERVADO: ESTADO.OBSERVADO,
      RECHAZADO: ESTADO.RECHAZADO,
      VERIFICADO: ESTADO.VERIFICADO,
      VALIDADO: ESTADO.VALIDADO,
      ELIMINADO: ESTADO.ELIMINADO,
    };
    return etiquetas[this.estado()] ?? ESTADO.ELABORADO;
  });

  // ── Cabecera de la solicitud ──────────────────────────────────────
  readonly camposEntidad = computed<SolicitudeInfoField[]>(() => [
    { label: 'Fecha', value: '' },
    { label: 'Ente rector', value: 'DIRECCIÓN GENERAL DE PRESUPUESTO PÚBLICO' },
    { label: 'Entidad / Pliego', value: 'MINISTERIO DE VIVIENDA, CONSTRUCCIÓN Y SANEAMIENTO' },
  ]);

  // ── Formulario (campos básicos) ───────────────────────────────────
  readonly justificacion = signal('');
  readonly sustento = signal<UploadedFileInfo | null>(null);
  readonly panelSustentoAbierto = signal(false);

  // Grabar solo con cambios: la foto se toma al pulsar Editar; sin foto (documento nuevo) se asume que hay cambios.
  private readonly fotoEdicion = signal<string | null>(null);
  private readonly fotoActual = computed(() => crearSnapshotFormulario({
    justificacion: this.justificacion().trim(),
    sustento: identidadArchivo(this.sustento() as { name: string; size?: number } | null),
  }));

  /** `true` cuando la grilla tiene al menos una fila calculada (tipo + monto confirmado con el check). */
  readonly gridCalculado = signal(false);
  /** `true` cuando el evaluador completó la evaluación de las filas evaluables de la grilla. */
  readonly gridEvaluado = signal(false);
  /** `true` cuando el aprobador completó la aceptación de las filas aceptables de la grilla. */
  readonly gridAceptado = signal(false);

  /** Referencia a la grilla para tomar su instantánea al grabar. */
  @ViewChild(EstructuraGastosComponent) private grid?: EstructuraGastosComponent;
  /** Estructura de gastos grabada en la solicitud, para restaurarla al abrir el documento. */
  readonly estructuraCargada = signal<EstructuraGastosSnapshot | null>(null);

  // «Grabar» se habilita cuando no es solo lectura, la grilla tiene una fila calculada (tipo + monto confirmado
  // con el check), el detalle de modificación cumple el mínimo de caracteres y hay un documento de sustento:
  // ambos son obligatorios. El error del detalle lo muestra el propio `text-area-control` (mínimo/obligatorio).
  readonly formValido = computed(() =>
    !this.soloLectura() && this.gridCalculado() && cumpleMinimoTextoLibre(this.justificacion()) && !!this.sustento(),
  );

  // «Validar» (evaluador) se habilita cuando completó el ajuste de la evaluación de las filas habilitadas de la grilla
  // y el documento ya trae el detalle de modificación y el documento de sustento (obligatorios del creador).
  readonly validacionLista = computed(() =>
    this.gridEvaluado() && cumpleMinimoTextoLibre(this.justificacion()) && !!this.sustento(),
  );

  // «Aceptar» (aprobador) se habilita cuando completó el ajuste de la aceptación de las filas habilitadas de la grilla
  // y el documento ya trae el detalle de modificación y el documento de sustento (obligatorios del creador).
  readonly aceptacionLista = computed(() =>
    this.gridAceptado() && cumpleMinimoTextoLibre(this.justificacion()) && !!this.sustento(),
  );

  // ── Historial y trazabilidad (del historial de estados) ───────────
  private readonly fuentesHistorial = computed<HistorialSource[]>(() =>
    (this.solicitud()?.historialEstados ?? []).map((h) => ({
      estadoBackend: h.estadoNuevo,
      fechaISO: h.createdAt,
      comentario: h.comentario,
      usuario: h.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno} ${h.creador.apellidoMaterno}` : '',
      rol: h.perfil?.cfgPerfil?.rol?.nombre ?? '',
    })),
  );
  readonly historial = computed(() => buildHistoryEntries(this.fuentesHistorial()));
  readonly comentarioActual = computed(() => buildCurrentComment(this.estado(), this.fuentesHistorial()));

  readonly trazabilidad = computed<ActionTrackerSummary[]>(() => {
    const historial = this.solicitud()?.historialEstados ?? [];
    const ultimo = (estado: string) => [...historial].reverse().find((h) => h.estadoNuevo === estado);
    const quien = (estado: string, label: string): ActionTrackerSummary => {
      const h = ultimo(estado);
      const nombre = h?.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno} ${h.creador.apellidoMaterno}` : '';
      return { label, actionBy: nombre.toUpperCase(), date: h ? new Date(h.createdAt).toLocaleString('es-PE') : '' };
    };
    // La modificación de la APM tiene cuatro pasos (diseño): Elaborado · Verificado · Validado · Aceptado.
    // El evaluador produce el estado VALIDADO (o la excepción OBSERVADO); mientras no ocurra, ese paso queda
    // «No asignado aún». El cuarto paso (aceptación final) refleja la decisión del aprobador, o la excepción.
    const cuarto = this.estado() === 'OBSERVADO'
      ? quien('OBSERVADO', 'Observado por')
      : this.estado() === 'RECHAZADO' ? quien('RECHAZADO', 'Rechazado por') : quien('APROBADO', 'Aceptado por');
    return [
      quien('ELABORADO', 'Elaborado por'),
      quien('VERIFICADO', 'Verificado por'),
      quien('VALIDADO', 'Validado por'),
      cuarto,
    ];
  });

  // ── Modales y avisos ──────────────────────────────────────────────
  readonly modalGrabar = signal(false);
  readonly modalVerificar = signal(false);
  readonly modalEliminar = signal(false);
  readonly modalAprobar = signal(false);
  readonly modalAceptar = signal(false);
  readonly modalValidar = signal(false);
  readonly modalObservar = signal(false);
  readonly modalRechazar = signal(false);
  readonly comentario = signal('');
  readonly motivoRechazo = signal('');
  readonly motivosRechazo = [...MOTIVOS_RECHAZO];
  readonly avisoAbierto = signal(false);
  readonly aviso = signal<SnackbarVariant>('creation-elaborated');

  ngOnInit(): void {
    this.catalogosApi.listarTiposDocumento().subscribe((tipos) => (this.tiposDocumento = tipos));
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.cargar(id);

    const estadoNavegacion = history.state as { fromSave?: boolean } | null;
    if (estadoNavegacion?.fromSave) this.mostrarAviso('creation-elaborated');
  }

  onSustentoConfirmado(archivo: File): void {
    this.sustento.set(archivo);
    this.panelSustentoAbierto.set(false);
  }

  regresar(): void {
    if (this.editando()) {
      this.editando.set(false);
      this.restaurarFormulario(this.solicitud());
      return;
    }
    void this.router.navigate([PROCESS_ROUTE]);
  }

  editar(): void {
    this.editando.set(true);
    this.avisoAbierto.set(false);
    this.fotoEdicion.set(this.fotoActual());
  }

  // ── Grabar ────────────────────────────────────────────────────────
  onConfirmarGrabar(): void {
    this.modalGrabar.set(false);
    const archivo = this.sustento();
    const estructura = this.grid?.snapshot() ?? null;
    const subirYElaborar = (id: string): Observable<unknown> =>
      of(null).pipe(
        switchMap(() => (archivo instanceof File ? this.sustentosApi.subir(id, archivo, 'sustento') : of(null))),
        switchMap(() => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'ELABORADO' })),
      );

    this.saving.set(true);

    if (this.solicitudId) {
      const id = this.solicitudId;
      this.solicitudesApi.actualizar(id, { justificacion: this.justificacion(), organoLinea: this.organo(), estructura })
        .pipe(switchMap(() => subirYElaborar(id)))
        .subscribe({
          next: () => { this.editando.set(false); this.mostrarAviso('creation-elaborated'); this.cargar(id); },
          error: () => this.cargar(id),
        });
      return;
    }

    const tipo = this.tiposDocumento.find((t) => t.codigo === CODIGO_DOCUMENTO);
    if (!tipo) { this.saving.set(false); return; }
    this.solicitudesFacade.crearSolicitud({
      tipoDocumentoId: tipo.id,
      tipoAccion: TIPO_ACCION,
      fechaRequerimiento: new Date().toISOString(),
      organoLinea: this.organo(),
      justificacion: this.justificacion(),
      cuentas: [],
      estructura,
    }).pipe(
      switchMap((creada) => { this.solicitudId = creada.id; return subirYElaborar(creada.id).pipe(map(() => creada.id)); }),
    ).subscribe({
      next: (id) => { this.saving.set(false); void this.router.navigate([PROCESS_ROUTE, REQUEST_SEGMENT, id], { state: { fromSave: true } }); },
      error: () => {
        this.saving.set(false);
        if (this.solicitudId) void this.router.navigate([PROCESS_ROUTE, REQUEST_SEGMENT, this.solicitudId]);
      },
    });
  }

  // ── Acciones de estado ────────────────────────────────────────────
  onConfirmarVerificar(): void {
    this.modalVerificar.set(false);
    this.accion((id) => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'VERIFICADO' }), 'creation-verified');
  }

  onConfirmarEliminar(): void {
    this.modalEliminar.set(false);
    this.accion((id) => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'ELIMINADO' }), 'creation-deleted');
  }

  abrirAprobar(): void { this.comentario.set(''); this.modalAprobar.set(true); }
  abrirAceptar(): void { this.comentario.set(''); this.modalAceptar.set(true); }
  abrirValidar(): void { this.comentario.set(''); this.modalValidar.set(true); }
  abrirObservar(): void { this.comentario.set(''); this.modalObservar.set(true); }
  abrirRechazar(): void { this.comentario.set(''); this.motivoRechazo.set(''); this.modalRechazar.set(true); }

  cerrarModalesAprobador(): void {
    this.modalAprobar.set(false);
    this.modalAceptar.set(false);
    this.modalValidar.set(false);
    this.modalObservar.set(false);
    this.modalRechazar.set(false);
  }

  onConfirmarAprobar(): void {
    this.modalAprobar.set(false);
    this.accion((id) => this.solicitudesFacade.aprobar(id), 'creation-approved');
  }

  onConfirmarValidar(): void {
    this.modalValidar.set(false);
    // El evaluador graba primero su estructura de evaluación y luego valida el documento con sus comentarios.
    const estructura = this.grid?.snapshot() ?? null;
    const comentario = this.comentario();
    this.accion(
      (id) => this.solicitudesApi.guardarEvaluacion(id, estructura).pipe(switchMap(() => this.solicitudesFacade.validar(id, comentario))),
      'modification-validated',
    );
  }

  onConfirmarAceptar(): void {
    this.modalAceptar.set(false);
    // El aprobador graba primero su estructura de aceptación y luego acepta el documento con su comentario de determinación.
    const estructura = this.grid?.snapshot() ?? null;
    const comentario = this.comentario();
    this.accion(
      (id) => this.solicitudesApi.guardarAceptacion(id, estructura).pipe(switchMap(() => this.solicitudesFacade.aprobar(id, comentario))),
      'modification-approved',
    );
  }

  onConfirmarObservar(): void {
    if (!this.comentario().trim()) return;
    this.modalObservar.set(false);
    this.accion((id) => this.solicitudesFacade.observar(id, this.comentario()), 'creation-observed');
  }

  onConfirmarRechazar(): void {
    if (!this.comentario().trim()) return;
    this.modalRechazar.set(false);
    this.accion((id) => this.solicitudesFacade.rechazar(id, this.comentario(), this.motivoRechazo() || undefined), 'creation-rejected');
  }

  /** Verificar, eliminar, aprobar, observar y rechazar: llamar, avisar y recargar. */
  private accion(llamada: (id: string) => Observable<unknown>, aviso: SnackbarVariant): void {
    const id = this.solicitudId;
    if (!id) return;
    this.saving.set(true);
    llamada(id).subscribe({
      next: () => { this.mostrarAviso(aviso); this.cargar(id); },
      error: () => this.saving.set(false),
    });
  }

  private mostrarAviso(variante: SnackbarVariant): void {
    this.aviso.set(variante);
    this.avisoAbierto.set(true);
  }

  private organo(): string {
    return (this.currentUser.user().unidad ?? this.currentUser.office ?? '').toUpperCase();
  }

  // ── Carga ─────────────────────────────────────────────────────────
  private cargar(id: string): void {
    this.cargando.set(true);
    this.solicitudesApi.obtenerDetalle(id).subscribe({
      next: (s) => {
        this.solicitudId = s.id;
        this.solicitud.set(s);
        this.editando.set(false);
        this.fotoEdicion.set(null);
        this.restaurarFormulario(s);
        this.cargando.set(false);
        this.saving.set(false);
      },
      error: () => { this.cargando.set(false); this.saving.set(false); },
    });
  }

  private restaurarFormulario(s: SolicitudResponse | null): void {
    this.estructuraCargada.set((s?.detalleModificacion as EstructuraGastosSnapshot | null) ?? null);
    this.justificacion.set((s?.asuntoMotivo ?? '').replace(/^\[[^\]]*\]\s*/, ''));
    const archivo = s?.sustentos?.find((x) => x.archivo?.nombreOriginal)?.archivo;
    this.sustento.set(archivo ? { name: archivo.nombreOriginal } : null);
  }
}
