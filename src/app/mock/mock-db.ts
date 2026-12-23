import type { NotificacionResponse } from '../core/api/notificaciones-api.service';
import type { HistorialItem, SolicitudResponse } from '../core/api/solicitudes-api.service';
import type { EstadoDocumento } from '../core/models/documento.model';
import {
  CODIGO_DOCUMENTO,
  CuentaBancariaDatos,
  CuentaBancariaRegistro,
  NOMBRE_DOCUMENTO,
} from '../modules/tesoreria/cuentas-bancarias/models/cuenta-bancaria.model';
import { ESTRUCTURA_GASTOS_ANIOS, ESTRUCTURA_GASTOS_FILAS } from '../modules/presupuesto/modificacion-apm/models/estructura-gastos.model';
import { USUARIOS_DEMO, UsuarioDemo } from './usuarios-demo';

/**
 * «Base de datos» del backend simulado: vive en el `localStorage` del navegador, así lo que hace un usuario lo ve
 * otro al iniciar sesión (en el mismo navegador). `reiniciarDatosDemo()` vuelve a los datos iniciales.
 */

const CLAVE = 'taller-siaf-rp:datos';
const VERSION = 8;

export interface NotificacionMock extends NotificacionResponse {
  /** Destinatario: un usuario puntual o, si no hay, todos los perfiles con este rol. */
  paraUsuarioId?: string;
  paraRolCodigo?: 'CREADOR' | 'APROBADOR';
}

export interface DatosTaller {
  version: number;
  solicitudes: SolicitudResponse[];
  registros: CuentaBancariaRegistro[];
  notificaciones: NotificacionMock[];
  correlativoDocumento: number;
  correlativoRegistro: number;
  secuencia: number;
}

export const TIPO_DOCUMENTO = { id: 'td-srcb', codigo: CODIGO_DOCUMENTO, nombre: NOMBRE_DOCUMENTO };
/** Tipo de documento del proceso «Modificación de la APM». */
export const TIPO_DOCUMENTO_SRMA = { id: 'td-srma', codigo: 'SRMA', nombre: 'Solicitud de modificación de la APM' };

/** Tipos de documento que conoce el backend simulado (para resolver `crearSolicitud` por id). */
const TIPOS_DOCUMENTO = [TIPO_DOCUMENTO, TIPO_DOCUMENTO_SRMA];

/** Resuelve el tipo de documento por su id; si no llega o no existe, usa el del proceso de ejemplo (SRCB). */
export function tipoDocumentoPorId(id?: string): { id: string; codigo: string; nombre: string } {
  return TIPOS_DOCUMENTO.find((t) => t.id === id) ?? TIPO_DOCUMENTO;
}

export const ENTIDAD_CREADORA = { id: 'ent-mef', codMef: '0001', siglas: 'MEF', nombre: 'Ministerio de Economía y Finanzas' };
export const UNIDAD_CREADORA = { id: 'uo-oga', sigla: 'OGA', nombre: 'Oficina General de Administración' };

export function leerDatos(): DatosTaller {
  try {
    const guardados = localStorage.getItem(CLAVE);
    if (guardados) {
      const datos = JSON.parse(guardados) as DatosTaller;
      if (datos.version === VERSION) return datos;
    }
  } catch {
    // Datos corruptos o sin acceso al almacenamiento: se empieza de nuevo.
  }
  const iniciales = crearDatosIniciales();
  guardarDatos(iniciales);
  return iniciales;
}

export function guardarDatos(datos: DatosTaller): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch {
    // Sin almacenamiento (modo privado estricto): los cambios duran lo que dure la pestaña.
  }
}

/** Vuelve a los datos iniciales de la demo. */
export function reiniciarDatosDemo(): void {
  guardarDatos(crearDatosIniciales());
}

export function nuevoId(datos: DatosTaller, prefijo: string): string {
  datos.secuencia += 1;
  return `${prefijo}-${datos.secuencia}`;
}

export function numeroDocumento(correlativo: number, fecha: Date, prefijo = 'PCB-SRCB'): string {
  return `${prefijo}-${String(correlativo).padStart(5, '0')}-${fecha.getFullYear()}-MEF-OGA`;
}

/** Prefijo del número formal del documento según su código (SRCB: cuentas bancarias; SRMA: modificación de la APM). */
export function prefijoDocumento(codigo: string): string {
  const prefijos: Record<string, string> = {
    SRCB: 'PCB-SRCB',
    SRMA: 'PMA-SRMA',
  };
  return prefijos[codigo] ?? `PCB-${codigo || 'SRCB'}`;
}

/** Tipo de documento (con id garantizado) para el campo `documento.catDocumento` de una notificación. */
export function catDocumentoNotificacion(s: SolicitudResponse): { id: string; codigo: string; nombre: string } {
  const c = s.catDocumento;
  return c?.id ? { id: c.id, codigo: c.codigo, nombre: c.nombre } : TIPO_DOCUMENTO;
}

export function filaHistorial(
  datos: DatosTaller,
  anterior: EstadoDocumento | null,
  nuevo: EstadoDocumento,
  fecha: string,
  usuario: UsuarioDemo,
  rol: { codigo: string; nombre: string },
  comentario: string | null = null,
): HistorialItem {
  return {
    id: nuevoId(datos, 'hist'),
    estadoAnterior: anterior,
    estadoNuevo: nuevo,
    comentario,
    createdAt: fecha,
    creador: { nombres: usuario.nombres, apellidoPaterno: usuario.apellidoPaterno, apellidoMaterno: usuario.apellidoMaterno },
    perfil: { cfgPerfil: { rol } },
  };
}

// ─── Datos iniciales ───────────────────────────────────────────────

const ROL_CREADOR = { codigo: 'CREADOR', nombre: 'Creador' };
const ROL_APROBADOR = { codigo: 'APROBADOR', nombre: 'Aprobador' };
const ROL_EVALUADOR = { codigo: 'EVALUADOR', nombre: 'Evaluador' };

interface Semilla {
  datos: CuentaBancariaDatos;
  /** Día en que se creó la solicitud (yyyy-mm-dd). */
  creada: string;
  estado: 'ELABORADO' | 'VERIFICADO' | 'APROBADO' | 'OBSERVADO' | 'RECHAZADO';
  justificacion: string;
  comentario?: string;
  registroInactivo?: boolean;
}

function cuenta(banco: string, tipo: 'CORRIENTE' | 'AHORROS', moneda: 'PEN' | 'USD', n: number, denominacion: string, apertura: string, recaudadora: boolean): CuentaBancariaDatos {
  return {
    bancoCodigo: banco,
    tipoCuenta: tipo,
    moneda,
    numeroCuenta: `${banco}100${String(58213400000000 + n * 7919).slice(-14)}`,
    denominacion,
    fechaApertura: apertura,
    esRecaudadora: recaudadora,
  };
}

const SEMILLAS: Semilla[] = [
  { creada: '2026-01-16', estado: 'APROBADO', justificacion: 'Cuenta para la recaudación de tasas por procedimientos administrativos.', datos: cuenta('018', 'CORRIENTE', 'PEN', 1, 'Recaudación de tasas administrativas', '2026-01-15', true) },
  { creada: '2026-02-04', estado: 'APROBADO', justificacion: 'Cuenta para pagos a proveedores del exterior en dólares.', datos: cuenta('002', 'CORRIENTE', 'USD', 2, 'Pagos a proveedores del exterior', '2026-02-03', false) },
  { creada: '2026-02-23', estado: 'APROBADO', justificacion: 'Cuenta de ahorros para el fondo de caja chica de la oficina.', datos: cuenta('003', 'AHORROS', 'PEN', 3, 'Fondo de caja chica', '2026-02-20', false) },
  { creada: '2026-03-12', estado: 'APROBADO', justificacion: 'Cuenta para la recaudación de multas administrativas.', datos: cuenta('011', 'CORRIENTE', 'PEN', 4, 'Recaudación de multas', '2026-03-11', true) },
  { creada: '2026-04-09', estado: 'APROBADO', justificacion: 'Cuenta para las transferencias a unidades ejecutoras.', datos: cuenta('018', 'CORRIENTE', 'PEN', 5, 'Transferencias a unidades ejecutoras', '2026-04-08', false) },
  { creada: '2026-05-20', estado: 'APROBADO', justificacion: 'Cuenta para garantías recibidas en moneda extranjera.', datos: cuenta('009', 'AHORROS', 'USD', 6, 'Garantías en moneda extranjera', '2026-05-19', false), registroInactivo: true },
  { creada: '2026-06-03', estado: 'APROBADO', justificacion: 'Cuenta para la recaudación de servicios no exclusivos.', datos: cuenta('018', 'CORRIENTE', 'PEN', 7, 'Recaudación de servicios no exclusivos', '2026-06-02', true) },
  { creada: '2026-07-15', estado: 'APROBADO', justificacion: 'Cuenta de ahorros para encargos a las oficinas desconcentradas.', datos: cuenta('002', 'AHORROS', 'PEN', 8, 'Encargos a oficinas desconcentradas', '2026-07-14', false) },
  { creada: '2026-08-06', estado: 'RECHAZADO', justificacion: 'Cuenta para la recaudación de derechos de trámite.', datos: cuenta('009', 'CORRIENTE', 'PEN', 9, 'Recaudación de derechos de trámite', '2026-08-05', true), comentario: '[Información incorrecta] La cuenta ya está registrada con el código CB-0004.' },
  { creada: '2026-08-24', estado: 'VERIFICADO', justificacion: 'Cuenta en dólares para los fondos de cooperación internacional.', datos: cuenta('003', 'CORRIENTE', 'USD', 10, 'Fondos de cooperación internacional', '2026-08-21', false) },
  { creada: '2026-09-02', estado: 'OBSERVADO', justificacion: 'Cuenta para la recaudación por alquiler de ambientes.', datos: cuenta('011', 'CORRIENTE', 'PEN', 11, 'Recaudación de alquileres', '2026-09-01', true), comentario: 'Adjunte la constancia de apertura emitida por el banco.' },
  { creada: '2026-09-09', estado: 'ELABORADO', justificacion: 'Cuenta de ahorros para el fondo de viáticos.', datos: cuenta('018', 'AHORROS', 'PEN', 12, 'Fondo de viáticos', '2026-09-08', false) },
];

function enFecha(dia: string, horas: number, dias = 0): string {
  const fecha = new Date(`${dia}T00:00:00`);
  fecha.setDate(fecha.getDate() + dias);
  fecha.setHours(horas, 15 + dias * 7, 0, 0);
  return fecha.toISOString();
}

function crearDatosIniciales(): DatosTaller {
  const datos: DatosTaller = {
    version: VERSION,
    solicitudes: [],
    registros: [],
    notificaciones: [],
    correlativoDocumento: 0,
    correlativoRegistro: 0,
    secuencia: 0,
  };
  const ana = USUARIOS_DEMO[0];
  const luis = USUARIOS_DEMO[1];
  const dennis = USUARIOS_DEMO[2];

  for (const semilla of SEMILLAS) {
    const id = nuevoId(datos, 'sol');
    datos.correlativoDocumento += 1;
    const creada = enFecha(semilla.creada, 9);
    const numero = numeroDocumento(datos.correlativoDocumento, new Date(creada));
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', enFecha(semilla.creada, 9, 0), ana, ROL_CREADOR),
    ];
    if (semilla.estado !== 'ELABORADO') {
      historial.push(filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), ana, ROL_CREADOR));
    }
    if (['APROBADO', 'OBSERVADO', 'RECHAZADO'].includes(semilla.estado)) {
      historial.push(filaHistorial(datos, 'VERIFICADO', semilla.estado, enFecha(semilla.creada, 11, 2), luis, ROL_APROBADOR, semilla.comentario ?? null));
    }
    const ultima = historial[historial.length - 1].createdAt;

    const solicitud: SolicitudResponse = {
      id,
      numero,
      catDocumento: TIPO_DOCUMENTO,
      tipoAccion: 'creacion',
      estado: semilla.estado,
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] ${semilla.justificacion}`,
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: ana.id, nombres: ana.nombres, apellidoPaterno: ana.apellidoPaterno, apellidoMaterno: ana.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleCuentaBancaria: { documentoId: id, ...semilla.datos },
      sustentos: [
        {
          id: nuevoId(datos, 'sus'),
          tipoSustento: 'sustento',
          archivo: { nombreOriginal: `Constancia de apertura ${String(datos.correlativoDocumento).padStart(2, '0')}.pdf`, storagePath: 'taller' },
        },
      ],
      historialEstados: historial,
    };
    datos.solicitudes.push(solicitud);

    if (semilla.estado === 'APROBADO') {
      datos.correlativoRegistro += 1;
      datos.registros.push({
        id: nuevoId(datos, 'cb'),
        codigo: `CB-${String(datos.correlativoRegistro).padStart(4, '0')}`,
        estado: semilla.registroInactivo ? 'Inactivo' : 'Activo',
        entidadSiglas: 'MEF',
        documentoId: id,
        numeroDocumento: numero,
        fechaRegistro: ultima,
        ...semilla.datos,
      });
    }
  }

  // Notificaciones: el aprobador tiene una solicitud por aprobar; el creador, una observada y otras ya leídas.
  const aviso = (s: SolicitudResponse, tipo: string, titulo: string, mensaje: string, leida: boolean, destino: Pick<NotificacionMock, 'paraUsuarioId' | 'paraRolCodigo'>): NotificacionMock => ({
    id: nuevoId(datos, 'not'),
    tipo,
    titulo,
    mensaje,
    leida,
    leidaEn: leida ? s.updatedAt ?? null : null,
    createdAt: s.updatedAt ?? s.createdAt,
    documento: { id: s.id, numero: s.numero, catDocumento: catDocumentoNotificacion(s) },
    ...destino,
  });
  const porEstado = (estado: string) => datos.solicitudes.filter((s) => s.estado === estado);
  for (const s of porEstado('VERIFICADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_VERIFICADO', 'Solicitud por aprobar', `La solicitud ${s.numero} fue verificada y espera su aprobación.`, false, { paraRolCodigo: 'APROBADOR' }));
  }
  for (const s of porEstado('OBSERVADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_OBSERVADO', 'Solicitud observada', `La solicitud ${s.numero} fue observada: revise el comentario y subsane.`, false, { paraUsuarioId: ana.id }));
  }
  for (const s of porEstado('RECHAZADO')) {
    datos.notificaciones.push(aviso(s, 'DOCUMENTO_RECHAZADO', 'Solicitud rechazada', `La solicitud ${s.numero} fue rechazada.`, true, { paraUsuarioId: ana.id }));
  }
  const ultimaAprobada = porEstado('APROBADO').at(-1);
  if (ultimaAprobada) {
    datos.notificaciones.push(aviso(ultimaAprobada, 'DOCUMENTO_APROBADO', 'Solicitud aprobada', `La solicitud ${ultimaAprobada.numero} fue aprobada.`, true, { paraUsuarioId: ana.id }));
  }

  // Proceso «Modificación de la APM»: documentos SRMA en varios estados (incluye uno verificado para el evaluador y
  // uno validado para el aprobador, además de los ya aprobados). No generan registro aparte.
  sembrarModificacionApm(datos, ana, dennis, luis);

  return datos;
}

/**
 * Estructura de gastos sembrada para un documento SRMA. Parte de las filas del diseño y confirma las primeras cuatro
 * (tipo + ajuste de la entidad). Con `conEvaluacion`, además trae el ajuste de la evaluación confirmado (como si el
 * evaluador ya lo hubiera registrado), para que el aprobador vea esas columnas al abrir el documento validado.
 * La aceptación arranca vacía: la completa el aprobador.
 */
function estructuraSrmaSembrada(conEvaluacion: boolean): { gastos: unknown[]; anexo: unknown[] } {
  const ajustes = ['-77,000.00', '-6,000.00', '77,000.00', '-88,000.00'];
  const tipos = [
    '1. Redistribución en la misma fuente',
    '2. Redistribución entre fuentes de financiamiento',
    '1. Redistribución en la misma fuente',
    '3. Reducción del techo',
  ];
  const gastos = ESTRUCTURA_GASTOS_FILAS.map((f, idx) => {
    const confirmado = idx < ajustes.length;
    const ajusteVal = confirmado ? ajustes[idx] : '';
    return {
      esNueva: false,
      fuente: f.fuente,
      categoria: f.categoria,
      generica: f.generica,
      asignacion: [...f.asignacion],
      tipo: confirmado ? tipos[idx] : '',
      ajuste: ESTRUCTURA_GASTOS_ANIOS.map(() => ajusteVal),
      confirmado,
      ajusteEval: ESTRUCTURA_GASTOS_ANIOS.map(() => (confirmado && conEvaluacion ? ajusteVal : '')),
      confirmadoEval: confirmado && conEvaluacion,
      ajusteAcept: ESTRUCTURA_GASTOS_ANIOS.map(() => ''),
      confirmadoAcept: false,
    };
  });
  return { gastos, anexo: [] };
}

/**
 * Documentos SRMA de la demo en varios estados. Usan su propia numeración (PMA-SRMA) y no tocan el correlativo del SRCB.
 * El flujo tiene evaluador entre el creador y el aprobador: los aprobados pasan por VALIDADO; se siembra además uno
 * VERIFICADO (pendiente del evaluador) y uno VALIDADO (pendiente del aprobador), con su estructura cargada.
 */
function sembrarModificacionApm(datos: DatosTaller, ana: UsuarioDemo, dennis: UsuarioDemo, luis: UsuarioDemo): void {
  const semillas: { creada: string; estado: 'VERIFICADO' | 'VALIDADO' | 'APROBADO'; justificacion: string }[] = [
    { creada: '2023-05-14', estado: 'APROBADO', justificacion: 'Modificación de metas físicas del programa presupuestal 0090.' },
    { creada: '2023-12-15', estado: 'APROBADO', justificacion: 'Ajuste de la asignación multianual por mayores recursos determinados.' },
    { creada: '2024-01-20', estado: 'APROBADO', justificacion: 'Reprogramación de la APM por transferencia de partidas entre categorías.' },
    { creada: '2024-06-15', estado: 'APROBADO', justificacion: 'Modificación de la APM por incorporación de saldos de balance.' },
    { creada: '2025-08-31', estado: 'VERIFICADO', justificacion: 'Ajuste de la APM del año 2 por variación de la proyección de ingresos.' },
    { creada: '2025-09-24', estado: 'VALIDADO', justificacion: 'Modificación de la APM por creación de una nueva actividad presupuestal.' },
  ];

  let correlativo = 0;
  for (const semilla of semillas) {
    const id = nuevoId(datos, 'sol');
    correlativo += 1;
    const creada = enFecha(semilla.creada, 9);
    const numero = numeroDocumento(correlativo, new Date(creada), prefijoDocumento('SRMA'));
    // Flujo: el creador elabora y verifica; el evaluador valida; el aprobador acepta.
    const historial: HistorialItem[] = [
      filaHistorial(datos, null, 'NUEVO', creada, ana, ROL_CREADOR),
      filaHistorial(datos, 'NUEVO', 'ELABORADO', enFecha(semilla.creada, 9, 0), ana, ROL_CREADOR),
      filaHistorial(datos, 'ELABORADO', 'VERIFICADO', enFecha(semilla.creada, 10, 1), ana, ROL_CREADOR),
    ];
    if (semilla.estado === 'VALIDADO' || semilla.estado === 'APROBADO') {
      historial.push(filaHistorial(datos, 'VERIFICADO', 'VALIDADO', enFecha(semilla.creada, 11, 2), dennis, ROL_EVALUADOR));
    }
    if (semilla.estado === 'APROBADO') {
      historial.push(filaHistorial(datos, 'VALIDADO', 'APROBADO', enFecha(semilla.creada, 12, 3), luis, ROL_APROBADOR));
    }
    const ultima = historial[historial.length - 1].createdAt;

    datos.solicitudes.push({
      id,
      numero,
      catDocumento: TIPO_DOCUMENTO_SRMA,
      tipoAccion: 'modificacion',
      estado: semilla.estado,
      asuntoMotivo: `[OFICINA GENERAL DE ADMINISTRACIÓN] ${semilla.justificacion}`,
      entidadCreadora: ENTIDAD_CREADORA,
      unidadCreadora: UNIDAD_CREADORA,
      creador: { id: ana.id, nombres: ana.nombres, apellidoPaterno: ana.apellidoPaterno, apellidoMaterno: ana.apellidoMaterno },
      fechaRegistro: creada,
      createdAt: creada,
      updatedAt: ultima,
      itemsCuenta: [],
      detalleCuentaBancaria: null,
      // La evaluación ya está registrada en los documentos validados y aprobados; el verificado aún no la trae.
      detalleModificacion: estructuraSrmaSembrada(semilla.estado !== 'VERIFICADO'),
      sustentos: [
        {
          id: nuevoId(datos, 'sus'),
          tipoSustento: 'sustento',
          archivo: { nombreOriginal: `Sustento modificación APM ${String(correlativo).padStart(2, '0')}.pdf`, storagePath: 'taller' },
        },
      ],
      historialEstados: historial,
    });
  }
}
