import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Trophy, Calendar, Shield, CheckCircle2, Copy, Check,
  Shuffle, Sparkles, UserPlus, UserMinus, RotateCcw,
  Award, Clock, MapPin, Edit3, Save, X, LogOut, Crown, ShieldCheck, KeyRound,
  ChevronLeft, ChevronRight, History, ExternalLink, Navigation, Camera, Image as ImageIcon,
  Plus, Trash2, DollarSign, ArrowUp, ArrowDown, ArrowLeftRight, Search, Phone, MessageCircle,
  HelpCircle, Compass, Archive, UserX, UserCheck, Mail, Lock, BadgeCheck, AlertCircle, RefreshCw
} from 'lucide-react';
import {
  collection, doc, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc,
  writeBatch, query, orderBy, getDoc, getDocs, where
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  sendEmailVerification,
  updateEmail
} from 'firebase/auth';
import { db, auth } from './firebase';

const MASTER_USERNAME = 'julian';
const ITEMS_POR_PAGINA_HISTORIAL = 5;
const ITEMS_POR_PAGINA_TABLA = 10;

const MODALIDADES = [
  { jugadoresPorEquipo: 5, label: 'Fútbol 5 (10 titulares)', totalTitulares: 10 },
  { jugadoresPorEquipo: 6, label: 'Fútbol 6 (12 titulares)', totalTitulares: 12 },
  { jugadoresPorEquipo: 7, label: 'Fútbol 7 (14 titulares)', totalTitulares: 14 },
  { jugadoresPorEquipo: 8, label: 'Fútbol 8 (16 titulares)', totalTitulares: 16 },
  { jugadoresPorEquipo: 11, label: 'Fútbol 11 (22 titulares)', totalTitulares: 22 },
];

const POSICIONES = ['Arquero', 'Defensor', 'Mediocampista', 'Delantero', 'Sin definir'];

const POS_CONFIG = {
  Arquero: { abbr: 'ARQ', bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: 'bg-amber-500' },
  Defensor: { abbr: 'DEF', bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300', dot: 'bg-sky-500' },
  Mediocampista: { abbr: 'MED', bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: 'bg-emerald-500' },
  Delantero: { abbr: 'DEL', bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: 'bg-rose-500' },
  'Sin definir': { abbr: 'S/D', bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', dot: 'bg-slate-400' },
};

function mezclarArrayReal(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function formatearMoneda(valor) {
  const num = Number(valor) || 0;
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(num);
}

function limpiarTelefonoParaWhatsApp(tel) {
  const digitos = (tel || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('54')) return digitos;
  if (digitos.startsWith('11') || digitos.startsWith('15') || digitos.length === 10) {
    return `549${digitos.replace(/^15/, '11')}`;
  }
  return digitos;
}

function procesarImagenAString(file, maxSize = 240, calidad = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);
        const dataUrl = canvas.toDataURL('image/jpeg', calidad);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function obtenerProximoJuevesISO() {
  const hoy = new Date();
  const dia = hoy.getDay();
  const diff = (4 - dia + 7) % 7 || 7;
  const prox = new Date(hoy);
  prox.setDate(hoy.getDate() + diff);
  return prox.toISOString().split('T')[0];
}

function obtenerProximoSabadoISO() {
  const hoy = new Date();
  const dia = hoy.getDay();
  const diff = (6 - dia + 7) % 7 || 7;
  const prox = new Date(hoy);
  prox.setDate(hoy.getDate() + diff);
  return prox.toISOString().split('T')[0];
}

function formatearFechaLarga(fechaISO, hora) {
  if (!fechaISO) return hora ? `Próximo partido · ${hora} hs` : 'Fecha a confirmar';
  const [y, m, d] = fechaISO.split('-').map(Number);
  const fechaObj = new Date(y, m - 1, d);
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const meses = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  const base = `${dias[fechaObj.getDay()]} ${d} de ${meses[m - 1]}`;
  return hora ? `${base} · ${hora} hs` : base;
}

function construirUrlMaps(cancha, ubicacionMaps) {
  const valor = (ubicacionMaps || '').trim();
  if (valor.startsWith('http://') || valor.startsWith('https://')) {
    return valor;
  }
  const queryTexto = valor || (cancha || '').trim();
  if (!queryTexto) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryTexto)}`;
}

function normalizarEmailAuth(usuarioOEmail) {
  const limpio = usuarioOEmail.trim().toLowerCase().replace(/\s+/g, '');
  if (limpio.includes('@')) return limpio;
  return `${limpio}@futbolmessi.app`;
}

function limpiarUsuarioInput(usuario) {
  return (usuario || '').trim().toLowerCase().replace(/\s+/g, '');
}

function esEmailReal(email) {
  return Boolean(email && email.includes('@') && !email.endsWith('@futbolmessi.app'));
}

function obtenerMailRealDeJugador(jugador, authUser) {
  if (jugador?.mail && esEmailReal(jugador.mail)) return jugador.mail;
  if (jugador?.email && esEmailReal(jugador.email)) return jugador.email;
  if (jugador?.usuario && esEmailReal(jugador.usuario)) return jugador.usuario;
  if (authUser && jugador?.id === authUser.uid && esEmailReal(authUser.email)) return authUser.email;
  return '';
}

function calcularEdad(fechaNac) {
  if (!fechaNac) return null;
  const hoy = new Date();
  const cumple = new Date(fechaNac + 'T00:00:00');
  let edad = hoy.getFullYear() - cumple.getFullYear();
  const m = hoy.getMonth() - cumple.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < cumple.getDate())) {
    edad--;
  }
  return edad;
}

function nombreCompleto(j) {
  return `${j?.nombre || ''} ${j?.apellido || ''}`.trim();
}

function obtenerIniciales(j) {
  const n = (j?.nombre || '').trim();
  const a = (j?.apellido || '').trim();
  if (n && a) return `${n[0]}${a[0]}`.toUpperCase();
  if (n) return n.slice(0, 2).toUpperCase();
  return '?';
}

export default function App() {
  const [activeTab, setActiveTab] = useState('fecha');
  const [cargandoAuth, setCargandoAuth] = useState(true);
  const [usuarioAuth, setUsuarioAuth] = useState(null);

  // Datos sincronizados desde Firestore
  const [jugadores, setJugadores] = useState([]);
  const [configGrupo, setConfigGrupo] = useState({
    nombreGrupo: 'Liga Chiquimafia',
    logoUrl: '/logo-chiquimafia.jpg',
    temporadaActual: 1,
  });
  const [partidosActivos, setPartidosActivos] = useState([]);
  const [cargandoPartidos, setCargandoPartidos] = useState(true);
  const [historial, setHistorial] = useState([]);
  const [temporadasArchivadas, setTemporadasArchivadas] = useState([]);

  // ID del partido activo seleccionado en Partido / Equipos
  const [partidoActivoId, setPartidoActivoId] = useState('');

  // Selectores de Temporada en Tabla e Historial
  const [temporadaTablaSeleccionada, setTemporadaTablaSeleccionada] = useState('actual');
  const [temporadaHistorialFiltro, setTemporadaHistorialFiltro] = useState('todas');

  // Paginación y búsqueda en Tabla, Historial y Plantel
  const [paginaTabla, setPaginaTabla] = useState(1);
  const [busquedaTabla, setBusquedaTabla] = useState('');
  const [paginaHistorial, setPaginaHistorial] = useState(1);
  const [historialExpandidoId, setHistorialExpandidoId] = useState(null);
  const [busquedaPlantel, setBusquedaPlantel] = useState('');
  const [filtroEstadoPlantel, setFiltroEstadoPlantel] = useState('activos');

  // Guía / Tour interactivo sincronizado en Firestore por usuario
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const [pasoGuia, setPasoGuia] = useState(0);
  const [guiaAutoEvaluadaUid, setGuiaAutoEvaluadaUid] = useState('');

  // Login / Registro / Recuperación
  const [vistaAuth, setVistaAuth] = useState('login');
  const [authLoginInput, setAuthLoginInput] = useState('');
  const [regUsuario, setRegUsuario] = useState('');
  const [regMail, setRegMail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [regNombre, setRegNombre] = useState('');
  const [regApellido, setRegApellido] = useState('');
  const [regTelefono, setRegTelefono] = useState('');
  const [regFechaNac, setRegFechaNac] = useState('1995-01-01');
  const [regPosicion, setRegPosicion] = useState('Sin definir');
  const [regFotoUrl, setRegFotoUrl] = useState('');
  const [authError, setAuthError] = useState('');
  const [authInfoMsg, setAuthInfoMsg] = useState('');
  const [procesandoAuth, setProcesandoAuth] = useState(false);

  // Cambio obligatorio de clave tras blanqueo por Master
  const [nuevaClaveUsuario, setNuevaClaveUsuario] = useState('');
  const [confirmarNuevaClaveUsuario, setConfirmarNuevaClaveUsuario] = useState('');
  const [errorCambioClave, setErrorCambioClave] = useState('');
  const [guardandoNuevaClave, setGuardandoNuevaClave] = useState(false);

  // Modal Master: Blanquear clave de un jugador
  const [modalBlanqueoJugador, setModalBlanqueoJugador] = useState(null);
  const [claveTemporalMaster, setClaveTemporalMaster] = useState('futbol123');
  const [guardandoBlanqueo, setGuardandoBlanqueo] = useState(false);

  // Controles de partido y edición
  const [jugadorParaSumarAdmin, setJugadorParaSumarAdmin] = useState('');
  const [editandoPartido, setEditandoPartido] = useState(false);
  const [tempFechaISO, setTempFechaISO] = useState('');
  const [tempHora, setTempHora] = useState('22:00');
  const [tempCancha, setTempCancha] = useState('');
  const [tempUbicacionMaps, setTempUbicacionMaps] = useState('');
  const [tempJugadoresPorEquipo, setTempJugadoresPorEquipo] = useState(7);
  const [tempValorCancha, setTempValorCancha] = useState('');

  // Modal Nuevo Partido
  const [modalNuevoPartidoAbierto, setModalNuevoPartidoAbierto] = useState(false);
  const [nuevoFechaISO, setNuevoFechaISO] = useState(obtenerProximoJuevesISO());
  const [nuevoHora, setNuevoHora] = useState('22:00');
  const [nuevoCancha, setNuevoCancha] = useState('Esquina Velez');
  const [nuevoUbicacionMaps, setNuevoUbicacionMaps] = useState('');
  const [nuevoJugadoresPorEquipo, setNuevoJugadoresPorEquipo] = useState(7);
  const [nuevoValorCancha, setNuevoValorCancha] = useState('');
  const [creandoPartido, setCreandoPartido] = useState(false);

  // Modal Editar Ficha de Jugador
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [jugadorEditandoId, setJugadorEditandoId] = useState(null);
  const [formUsuario, setFormUsuario] = useState('');
  const [formMail, setFormMail] = useState('');
  const [formNombre, setFormNombre] = useState('');
  const [formApellido, setFormApellido] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formFechaNac, setFormFechaNac] = useState('');
  const [formPosicion, setFormPosicion] = useState('Sin definir');
  const [formFotoUrl, setFormFotoUrl] = useState('');
  const [guardandoFicha, setGuardandoFicha] = useState(false);
  const [enviandoVerificacion, setEnviandoVerificacion] = useState(false);
  const [chequeandoVerificacion, setChequeandoVerificacion] = useState(false);
  const [mensajeVerificacionMail, setMensajeVerificacionMail] = useState('');

  // Modal Logo y Nombre del Grupo (Solo Master)
  const [modalLogoAbierto, setModalLogoAbierto] = useState(false);
  const [tempNombreGrupo, setTempNombreGrupo] = useState('');
  const [tempLogoUrl, setTempLogoUrl] = useState('');
  const [guardandoLogo, setGuardandoLogo] = useState(false);

  // Feedback UI
  const [copiado, setCopiado] = useState(false);
  const [notificacion, setNotificacion] = useState('');
  const [confirmarCerrarTemporada, setConfirmarCerrarTemporada] = useState(false);
  const [confirmarEliminarPartido, setConfirmarEliminarPartido] = useState(false);

  const mostrarNotif = (msg) => {
    setNotificacion(msg);
    setTimeout(() => setNotificacion(''), 3500);
  };

  // --- ESCUCHAR SESIÓN ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
      if (!user) {
        setGuiaAutoEvaluadaUid('');
      }
      setCargandoAuth(false);
    });
    return () => unsub();
  }, []);

  // --- ESCUCHAR CONFIGURACIÓN DEL GRUPO ---
  useEffect(() => {
    const configRef = doc(db, 'configuracion', 'general');
    const unsubConfig = onSnapshot(
      configRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setConfigGrupo({
            nombreGrupo: docSnap.data().nombreGrupo || 'Liga Chiquimafia',
            logoUrl: docSnap.data().logoUrl || '/logo-chiquimafia.jpg',
            temporadaActual: Number(docSnap.data().temporadaActual) || 1,
          });
        }
      },
      () => {}
    );
    return () => unsubConfig();
  }, []);

  // --- ESCUCHAR FIRESTORE CUANDO HAY SESIÓN ---
  useEffect(() => {
    if (!usuarioAuth) return;

    const unsubJugadores = onSnapshot(collection(db, 'jugadores'), (snapshot) => {
      const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setJugadores(lista);
    });

    const unsubPartidosActivos = onSnapshot(collection(db, 'partidos_activos'), (snapshot) => {
      const lista = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (a.fechaISO || '').localeCompare(b.fechaISO || ''));

      setPartidosActivos(lista);
      setCargandoPartidos(false);

      if (lista.length > 0) {
        setPartidoActivoId((prev) => {
          if (!prev || !lista.some((p) => p.id === prev)) {
            return lista[0].id;
          }
          return prev;
        });
      } else {
        setPartidoActivoId('');
      }
    });

    const qHistorial = query(collection(db, 'historial_partidos'), orderBy('timestamp', 'desc'));
    const unsubHistorial = onSnapshot(qHistorial, (snapshot) => {
      const hist = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setHistorial(hist);
    });

    const qTemporadas = query(collection(db, 'temporadas_archivadas'), orderBy('numero', 'desc'));
    const unsubTemporadas = onSnapshot(qTemporadas, (snapshot) => {
      const temps = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setTemporadasArchivadas(temps);
    });

    return () => {
      unsubJugadores();
      unsubPartidosActivos();
      unsubHistorial();
      unsubTemporadas();
    };
  }, [usuarioAuth]);

  // --- PERFIL Y PERMISOS ---
  const miPerfil = useMemo(() => {
    if (!usuarioAuth) return null;
    return jugadores.find((j) => j.id === usuarioAuth.uid) || null;
  }, [usuarioAuth, jugadores]);

  const miRol = miPerfil?.rol || 'jugador';
  const esMaster = miRol === 'master';
  const esAdminOMaster = miRol === 'master' || miRol === 'admin';
  const temporadaActualNum = Number(configGrupo.temporadaActual) || 1;

  // Sincronizar automáticamente mailVerified si el usuario verificó su correo en Firebase Auth
  useEffect(() => {
    if (!usuarioAuth || !miPerfil) return;
    if (usuarioAuth.emailVerified && !miPerfil.mailVerificado) {
      updateDoc(doc(db, 'jugadores', usuarioAuth.uid), {
        mailVerificado: true,
      }).catch(() => {});
    }
  }, [usuarioAuth, miPerfil]);

  // --- PASOS DE LA GUÍA INTERACTIVA SEGÚN EL ROL ---
  const pasosDeLaGuia = useMemo(() => {
    const pasosBase = [
      {
        tab: 'fecha',
        badge: 'Paso 1 · Bienvenida',
        titulo: `¡Bienvenido a ${configGrupo.nombreGrupo}!`,
        descripcion:
          'Esta guía rápida te muestra dónde encontrar cada dato de los partidos semanales. Solo aparece la primera vez y podés volver a abrirla cuando quieras tocando el botón "?" arriba.',
        puntos: [
          'Partido: convocatorias abiertas para anotarte o bajarte.',
          'Equipos: formaciones armadas antes de jugar.',
          'Tabla: ranking de puntos por temporada y archivo de temporadas cerradas.',
          'Historial y Plantel: partidos pasados por temporada y fichas del grupo.',
        ],
      },
      {
        tab: 'fecha',
        badge: 'Paso 2 · Convocatoria (Solapa Partido)',
        titulo: 'Cómo anotarte y ver los datos de la cancha',
        descripcion:
          'En la solapa Partido ves el día, horario, complejo y el enlace directo a Google Maps para llegar.',
        puntos: [
          'Si se cargó el valor total de la cancha, vas a ver el monto exacto dividido por jugador.',
          'Tocá el botón verde "Anotarme" para entrar entre los titulares (si se llena el cupo, pasás automático a Suplentes).',
          'Si surge un imprevisto, tocá "Darse de baja" y el primer suplente sube solo.',
        ],
      },
      {
        tab: 'equipos',
        badge: 'Paso 3 · Formaciones (Solapa Equipos)',
        titulo: 'Dónde ver cómo quedaron armados los equipos',
        descripcion:
          'Antes de cada partido, acá vas a ver los dos equipos confirmados: Equipo A (Claro) y Equipo B (Oscuro).',
        puntos: [
          'Los equipos se arman equilibrando posiciones (Arquero, Defensor, Medio, Delantero) y puntaje de la tabla.',
          'En la cabecera de cada equipo ves el total de puntos acumulados y el promedio de edad.',
        ],
      },
      {
        tab: 'tabla',
        badge: 'Paso 4 · Estadísticas (Solapa Tabla)',
        titulo: 'Tabla de posiciones por Temporada',
        descripcion:
          `Acá se acumulan los resultados de la temporada en curso (Temporada ${temporadaActualNum}) y podés consultar cómo quedaron las temporadas anteriores.`,
        puntos: [
          'Victoria: +3 puntos · Empate: +1 punto · Derrota: 0 puntos.',
          'Usá el selector de arriba en la Tabla para alternar entre la temporada en curso y las temporadas ya finalizadas.',
        ],
      },
      {
        tab: 'historial',
        badge: 'Paso 5 · Archivo (Solapa Historial)',
        titulo: 'Resultados y formaciones por Temporada',
        descripcion:
          'Cada partido finalizado queda guardado en esta pestaña con filtro por temporada y paginación.',
        puntos: [
          'Podés filtrar por Temporada 1, Temporada 2 o ver todos los partidos juntos, y tocar "Ver equipos" para revisar cada formación.',
        ],
      },
      {
        tab: 'plantel',
        badge: 'Paso 6 · Tu Perfil (Solapa Plantel)',
        titulo: 'Editá tu ficha, verificá tu mail y contactá compañeros',
        descripcion:
          'En Plantel ves la lista de jugadores con su posición y teléfono. Cada uno puede editar su propia ficha.',
        puntos: [
          'Desde tu avatar arriba a la derecha o el lápiz junto a tu nombre podés editar tu foto de perfil, posición, teléfono y verificar tu mail.',
          'Si cargás tu teléfono (opcional), tus compañeros tienen un botón directo para invitarte por WhatsApp.',
        ],
      },
    ];

    if (esAdminOMaster) {
      pasosBase.push(
        {
          tab: 'fecha',
          badge: `Guía ${miRol.toUpperCase()} · Paso 7`,
          esAdminStep: true,
          titulo: 'Cómo crear y configurar un partido (Admin / Master)',
          descripcion:
            'Tenés permisos de organización para abrir convocatorias nuevas o editar las existentes desde la solapa Partido.',
          puntos: [
            'Tocá "+ Nuevo Partido" (o "Abrir Nueva Convocatoria" si no hay ninguno activo) para crear un partido nuevo o uno en paralelo (ej. Jueves y Sábado).',
            'Completá: Tipo de cancha (Fútbol 5, 6, 7, 8 u 11), Día exacto, Hora, Valor total de la cancha ($), Nombre del predio y link de Google Maps.',
            'Con el lápiz (✎) editás esos datos, con el tacho (🗑) cancelás la convocatoria, y desde el panel violeta podés sumar o bajar jugadores manualmente.',
          ],
        },
        {
          tab: 'equipos',
          badge: `Guía ${miRol.toUpperCase()} · Paso 8`,
          esAdminStep: true,
          titulo: 'Cómo armar los equipos y cargar el resultado',
          descripcion:
            'En la solapa Equipos tenés el panel de control completo para organizar el partido y cerrar la fecha.',
          puntos: [
            'Usá "Armado Parejo (Posición + Puntos)" para equilibrar arqueros y punteros, o "Mezclar al Azar" para sortear.',
            'Podés mover jugadores entre Equipo A y B con ⇄ A / ⇄ B, o subir/bajar puestos con ↑ / ↓.',
            'Al terminar el partido, tocá Ganó Equipo A, Empate o Ganó Equipo B: suma los puntos a la tabla y archiva el partido en la temporada actual.',
          ],
        }
      );
    }

    if (esMaster) {
      pasosBase.push({
        tab: 'plantel',
        badge: 'Guía MASTER · Paso 9',
        esAdminStep: true,
        titulo: 'Funciones exclusivas de Master',
        descripcion:
          'Como creador del grupo tenés controles adicionales sobre usuarios, temporadas y estética:',
        puntos: [
          'Gestión de usuarios en Plantel: junto a cada jugador tenés el selector de rol (Jugador / Admin) y los íconos de blanquear clave (🔑), desactivar/activar cuenta y editar ficha (✎).',
          'Identidad del grupo: tocá el botón amarillo con ícono de imagen arriba para cambiar el escudo o el nombre del torneo.',
          'Cerrar Temporada: en Tabla tenés el botón "Cerrar Temporada" que guarda la tabla final histórica y arranca la siguiente temporada en 0 puntos.',
        ],
      });
    }

    return pasosBase;
  }, [configGrupo.nombreGrupo, esAdminOMaster, esMaster, miRol, temporadaActualNum]);

  useEffect(() => {
    if (!usuarioAuth || !miPerfil) return;
    if (miPerfil.activo === false || miPerfil.blanqueoPendiente) return;
    if (guiaAutoEvaluadaUid === usuarioAuth.uid) return;

    setGuiaAutoEvaluadaUid(usuarioAuth.uid);
    if (!miPerfil.guiaVista) {
      setPasoGuia(0);
      setActiveTab('fecha');
      setGuiaAbierta(true);
    }
  }, [usuarioAuth, miPerfil, guiaAutoEvaluadaUid]);

  const abrirGuiaManualmente = () => {
    setPasoGuia(0);
    setActiveTab(pasosDeLaGuia[0]?.tab || 'fecha');
    setGuiaAbierta(true);
  };

  const cerrarGuia = async () => {
    setGuiaAbierta(false);
    if (usuarioAuth && miPerfil && !miPerfil.guiaVista) {
      try {
        await updateDoc(doc(db, 'jugadores', usuarioAuth.uid), {
          guiaVista: true,
        });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const irAPasoGuia = (nuevoIndice) => {
    if (nuevoIndice < 0 || nuevoIndice >= pasosDeLaGuia.length) return;
    setPasoGuia(nuevoIndice);
    const tabDestino = pasosDeLaGuia[nuevoIndice]?.tab;
    if (tabDestino) {
      setActiveTab(tabDestino);
    }
  };

  // --- PARTIDO ACTIVO SELECCIONADO ---
  const partido = useMemo(() => {
    if (partidosActivos.length === 0) return null;
    return partidosActivos.find((p) => p.id === partidoActivoId) || partidosActivos[0];
  }, [partidosActivos, partidoActivoId]);

  const jugadoresPorEquipo = Number(partido?.jugadoresPorEquipo) || 7;
  const cupoTitulares = jugadoresPorEquipo * 2;
  const valorTotalCancha = Number(partido?.valorCancha) || 0;
  const valorPorJugador = valorTotalCancha > 0 ? Math.round(valorTotalCancha / cupoTitulares) : 0;

  const indicePartidoActivo = useMemo(
    () => (partido ? partidosActivos.findIndex((p) => p.id === partido.id) : -1),
    [partidosActivos, partido]
  );

  // --- SUBIDA DE IMÁGENES ---
  const handleSeleccionarFotoRegistro = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const comprimida = await procesarImagenAString(file, 220, 0.8);
      setRegFotoUrl(comprimida);
    } catch {
      mostrarNotif('No se pudo procesar la imagen');
    }
  };

  const handleSeleccionarFotoFicha = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const comprimida = await procesarImagenAString(file, 220, 0.8);
      setFormFotoUrl(comprimida);
    } catch {
      mostrarNotif('No se pudo procesar la imagen');
    }
  };

  const handleSeleccionarLogoGrupo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const comprimida = await procesarImagenAString(file, 260, 0.85);
      setTempLogoUrl(comprimida);
    } catch {
      mostrarNotif('No se pudo procesar el logo');
    }
  };

  const abrirModalLogo = () => {
    if (!esMaster) return;
    setTempNombreGrupo(configGrupo.nombreGrupo || 'Liga Chiquimafia');
    setTempLogoUrl(configGrupo.logoUrl || '');
    setModalLogoAbierto(true);
  };

  const guardarLogoGrupo = async (e) => {
    e.preventDefault();
    if (!esMaster) return;
    setGuardandoLogo(true);
    try {
      await setDoc(
        doc(db, 'configuracion', 'general'),
        {
          nombreGrupo: tempNombreGrupo.trim() || 'Liga Chiquimafia',
          logoUrl: tempLogoUrl || '',
        },
        { merge: true }
      );
      mostrarNotif('Logo y nombre del grupo actualizados');
      setModalLogoAbierto(false);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar el logo. Revisá las reglas de Firestore.');
    } finally {
      setGuardandoLogo(false);
    }
  };

  // --- CREAR / CANCELAR PARTIDO ---
  const abrirModalNuevoPartido = () => {
    if (!esAdminOMaster) return;
    setNuevoFechaISO(partidosActivos.length === 0 ? obtenerProximoJuevesISO() : obtenerProximoSabadoISO());
    setNuevoHora(partidosActivos.length === 0 ? '22:00' : '18:00');
    setNuevoCancha(partido?.cancha || 'Esquina Velez');
    setNuevoUbicacionMaps(partido?.ubicacionMaps || '');
    setNuevoJugadoresPorEquipo(7);
    setNuevoValorCancha(partido?.valorCancha ? String(partido.valorCancha) : '');
    setModalNuevoPartidoAbierto(true);
  };

  const crearNuevoPartido = async (e) => {
    e.preventDefault();
    if (!esAdminOMaster) return;
    setCreandoPartido(true);
    const mod = Number(nuevoJugadoresPorEquipo) || 7;
    const valorNum = Number(nuevoValorCancha) || 0;
    const fechaTxt = formatearFechaLarga(nuevoFechaISO, nuevoHora);

    try {
      const nuevoDocRef = await addDoc(collection(db, 'partidos_activos'), {
        fechaISO: nuevoFechaISO,
        hora: nuevoHora,
        fecha: fechaTxt,
        cancha: nuevoCancha.trim() || 'Cancha a confirmar',
        ubicacionMaps: nuevoUbicacionMaps.trim(),
        jugadoresPorEquipo: mod,
        valorCancha: valorNum,
        titularesIds: [],
        suplentesIds: [],
        equipoAIds: [],
        equipoBIds: [],
        createdAt: Date.now(),
      });
      setPartidoActivoId(nuevoDocRef.id);
      setModalNuevoPartidoAbierto(false);
      setActiveTab('fecha');
      mostrarNotif(`¡Convocatoria abierta! (${fechaTxt})`);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al crear el partido. Revisá las reglas de Firestore.');
    } finally {
      setCreandoPartido(false);
    }
  };

  const cancelarPartidoActivo = async () => {
    if (!esAdminOMaster || !partido) return;
    try {
      await deleteDoc(doc(db, 'partidos_activos', partido.id));
      setConfirmarEliminarPartido(false);
      setEditandoPartido(false);
      mostrarNotif('Convocatoria cancelada y eliminada');
    } catch (err) {
      console.error(err);
      mostrarNotif('No se pudo cancelar el partido');
    }
  };

  // --- LOGIN / REGISTRO / RECUPERACIÓN ---
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfoMsg('');
    setProcesandoAuth(true);

    try {
      if (vistaAuth === 'recuperar') {
        const mailRec = authLoginInput.trim().toLowerCase();
        if (!esEmailReal(mailRec)) {
          setAuthError(
            'Ingresá un correo electrónico real válido. Si te registraste solo con nombre de usuario sin mail, pedile al Master (Julián) que te blanquee la clave.'
          );
          setProcesandoAuth(false);
          return;
        }
        await sendPasswordResetEmail(auth, mailRec);
        setAuthInfoMsg(
          `¡Listo! Enviamos un correo de verificación y restablecimiento a ${mailRec}. Revisá tu bandeja de entrada o spam.`
        );
        setProcesandoAuth(false);
        return;
      }

      if (vistaAuth === 'registro') {
        const usuarioLimpio = limpiarUsuarioInput(regUsuario);
        const mailLimpio = regMail.trim().toLowerCase();

        if (!usuarioLimpio || usuarioLimpio.length < 3) {
          setAuthError('El nombre de usuario debe tener al menos 3 caracteres (sin espacios).');
          setProcesandoAuth(false);
          return;
        }
        if (usuarioLimpio.includes('@')) {
          setAuthError('En "Usuario" escribí solo tu apodo o usuario (sin @). Si tenés correo, ponelo en el campo "Mail".');
          setProcesandoAuth(false);
          return;
        }
        if (mailLimpio && !esEmailReal(mailLimpio)) {
          setAuthError('El formato del Mail ingresado no es válido.');
          setProcesandoAuth(false);
          return;
        }
        if (!regNombre.trim() || !regApellido.trim()) {
          setAuthError('Completá tu nombre y apellido.');
          setProcesandoAuth(false);
          return;
        }
        if (authPassword.length < 6) {
          setAuthError('La contraseña debe tener al menos 6 caracteres.');
          setProcesandoAuth(false);
          return;
        }

        // Si cargó mail real, registramos en Firebase Auth con ese mail real para permitir verificación y recupero;
        // si no cargó mail, usamos <usuario>@futbolmessi.app
        const emailParaAuth = mailLimpio ? mailLimpio : `${usuarioLimpio}@futbolmessi.app`;

        const cred = await createUserWithEmailAndPassword(auth, emailParaAuth, authPassword);
        const rolAsignado = usuarioLimpio === MASTER_USERNAME.toLowerCase() ? 'master' : 'jugador';

        await setDoc(doc(db, 'jugadores', cred.user.uid), {
          usuario: usuarioLimpio,
          mail: mailLimpio,
          email: emailParaAuth,
          mailVerificado: false,
          nombre: regNombre.trim(),
          apellido: regApellido.trim(),
          telefono: regTelefono.trim(),
          fechaNacimiento: regFechaNac,
          posicion: regPosicion,
          fotoUrl: regFotoUrl || '',
          rol: rolAsignado,
          activo: true,
          guiaVista: false,
          blanqueoPendiente: false,
          pj: 0,
          pg: 0,
          pe: 0,
          pp: 0,
          puntos: 0,
        });

        mostrarNotif(`¡Bienvenido ${regNombre.trim()}! Cuenta creada como ${rolAsignado.toUpperCase()}`);
      } else {
        // LOGIN: acepta tanto Usuario como Mail
        const entrada = authLoginInput.trim().toLowerCase();
        let emailParaLogin = normalizarEmailAuth(entrada);

        // Si escribió un usuario (sin @), buscamos en Firestore si tiene asociado un mail real en Auth
        if (!entrada.includes('@')) {
          try {
            const qUser = query(collection(db, 'jugadores'), where('usuario', '==', entrada));
            const snapUser = await getDocs(qUser);
            if (!snapUser.empty) {
              const datosJug = snapUser.docs[0].data();
              if (datosJug.email) {
                emailParaLogin = datosJug.email;
              } else if (datosJug.mail && esEmailReal(datosJug.mail)) {
                emailParaLogin = datosJug.mail;
              }
            }
          } catch {
            // Si las reglas no permiten query sin auth, sigue con @futbolmessi.app
          }
        }

        const cred = await signInWithEmailAndPassword(auth, emailParaLogin, authPassword);
        const docRef = doc(db, 'jugadores', cred.user.uid);
        const snap = await getDoc(docRef);

        if (snap.exists()) {
          const data = snap.data();
          if (data.activo === false) {
            await signOut(auth);
            setAuthError('Tu cuenta fue desactivada por el administrador. Contactá al Master si creés que es un error.');
            setProcesandoAuth(false);
            return;
          }

          // Migración silenciosa para cuentas creadas previamente con email en el campo usuario
          const mailDetectado = obtenerMailRealDeJugador(data, cred.user);
          if (mailDetectado && !data.mail) {
            await updateDoc(docRef, {
              mail: mailDetectado,
              usuario: data.usuario?.includes('@') ? data.usuario.split('@')[0] : data.usuario,
            });
          }
        } else {
          const userBase = entrada.includes('@') ? entrada.split('@')[0] : entrada;
          const rolAsignado = userBase === MASTER_USERNAME.toLowerCase() ? 'master' : 'jugador';
          await setDoc(docRef, {
            usuario: userBase,
            mail: esEmailReal(emailParaLogin) ? emailParaLogin : '',
            email: emailParaLogin,
            mailVerificado: Boolean(cred.user.emailVerified),
            nombre: userBase,
            apellido: '',
            telefono: '',
            fechaNacimiento: '1995-01-01',
            posicion: 'Sin definir',
            fotoUrl: '',
            rol: rolAsignado,
            activo: true,
            guiaVista: false,
            blanqueoPendiente: false,
            pj: 0,
            pg: 0,
            pe: 0,
            pp: 0,
            puntos: 0,
          });
        }
      }
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') {
        setAuthError('Ese usuario o mail ya está registrado. Probá iniciando sesión o recuperando tu clave.');
      } else if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found'
      ) {
        setAuthError(
          'Usuario/mail o contraseña incorrectos. Si el Master te blanqueó la clave, pedile la clave temporal.'
        );
      } else if (err.code === 'auth/weak-password') {
        setAuthError('La contraseña debe tener al menos 6 caracteres.');
      } else if (err.code === 'auth/invalid-email') {
        setAuthError('El formato del usuario o correo electrónico no es válido.');
      } else {
        setAuthError('No se pudo completar la operación. Verificá los datos e intentá de nuevo.');
      }
    } finally {
      setProcesandoAuth(false);
    }
  };

  // --- COMPLETAR CAMBIO DE CONTRASEÑA TRAS BLANQUEO ---
  const handleCompletarCambioClave = async (e) => {
    e.preventDefault();
    setErrorCambioClave('');
    if (nuevaClaveUsuario.length < 6) {
      setErrorCambioClave('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (nuevaClaveUsuario !== confirmarNuevaClaveUsuario) {
      setErrorCambioClave('Las contraseñas no coinciden.');
      return;
    }
    if (!auth.currentUser) return;

    setGuardandoNuevaClave(true);
    try {
      await updatePassword(auth.currentUser, nuevaClaveUsuario);
      await updateDoc(doc(db, 'jugadores', auth.currentUser.uid), {
        blanqueoPendiente: false,
        claveTemporalAsignada: '',
      });
      setNuevaClaveUsuario('');
      setConfirmarNuevaClaveUsuario('');
      mostrarNotif('¡Contraseña actualizada! Ya podés usar la app con tu nueva clave.');
    } catch (err) {
      console.error(err);
      setErrorCambioClave(
        'Por seguridad, cerrá sesión, volvé a ingresar con la clave temporal y cambiá tu contraseña enseguida.'
      );
    } finally {
      setGuardandoNuevaClave(false);
    }
  };

  const cerrarSesion = async () => {
    await signOut(auth);
    setActiveTab('fecha');
    setVistaAuth('login');
  };

  // --- HELPERS DE LISTAS ---
  const getJugador = (id) => jugadores.find((j) => j.id === id);

  const jugadoresActivos = useMemo(
    () => jugadores.filter((j) => j.activo !== false),
    [jugadores]
  );

  const titulares = useMemo(
    () => (partido?.titularesIds || []).map(getJugador).filter(Boolean),
    [partido?.titularesIds, jugadores]
  );

  const suplentes = useMemo(
    () => (partido?.suplentesIds || []).map(getJugador).filter(Boolean),
    [partido?.suplentesIds, jugadores]
  );

  const equipoA = useMemo(
    () => (partido?.equipoAIds || []).map(getJugador).filter(Boolean),
    [partido?.equipoAIds, jugadores]
  );

  const equipoB = useMemo(
    () => (partido?.equipoBIds || []).map(getJugador).filter(Boolean),
    [partido?.equipoBIds, jugadores]
  );

  const estoyAnotado = useMemo(() => {
    if (!usuarioAuth || !partido) return false;
    return (
      (partido.titularesIds || []).includes(usuarioAuth.uid) ||
      (partido.suplentesIds || []).includes(usuarioAuth.uid)
    );
  }, [usuarioAuth, partido]);

  const jugadoresNoAnotados = useMemo(() => {
    if (!partido) return [];
    const anotados = new Set([...(partido.titularesIds || []), ...(partido.suplentesIds || [])]);
    return jugadoresActivos
      .filter((j) => !anotados.has(j.id))
      .sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b)));
  }, [jugadoresActivos, partido]);

  // --- TABLA ACTUAL Y TABLAS ARCHIVADAS POR TEMPORADA ---
  const tablaActualOrdenada = useMemo(() => {
    return [...jugadoresActivos].sort((a, b) => {
      if ((b.puntos || 0) !== (a.puntos || 0)) return (b.puntos || 0) - (a.puntos || 0);
      if ((b.pg || 0) !== (a.pg || 0)) return (b.pg || 0) - (a.pg || 0);
      const efA = a.pj > 0 ? a.puntos / (a.pj * 3) : 0;
      const efB = b.pj > 0 ? b.puntos / (b.pj * 3) : 0;
      return efB - efA;
    });
  }, [jugadoresActivos]);

  const rankingMap = useMemo(() => {
    const map = {};
    tablaActualOrdenada.forEach((j, idx) => {
      map[j.id] = idx + 1;
    });
    return map;
  }, [tablaActualOrdenada]);

  const temporadaArchivadaVista = useMemo(() => {
    if (temporadaTablaSeleccionada === 'actual') return null;
    const num = Number(temporadaTablaSeleccionada);
    return temporadasArchivadas.find((t) => Number(t.numero) === num) || null;
  }, [temporadaTablaSeleccionada, temporadasArchivadas]);

  const filasTablaActiva = useMemo(() => {
    if (temporadaTablaSeleccionada === 'actual') {
      return tablaActualOrdenada.map((j, idx) => ({
        id: j.id,
        posicionGlobal: idx + 1,
        nombre: nombreCompleto(j),
        posicionCancha: j.posicion,
        fotoUrl: j.fotoUrl || '',
        puntos: j.puntos || 0,
        pj: j.pj || 0,
        pg: j.pg || 0,
        pe: j.pe || 0,
        pp: j.pp || 0,
      }));
    }
    if (temporadaArchivadaVista) {
      return (temporadaArchivadaVista.tabla || []).map((fila, idx) => {
        const jugVivo = getJugador(fila.id);
        return {
          ...fila,
          posicionGlobal: idx + 1,
          fotoUrl: jugVivo?.fotoUrl || fila.fotoUrl || '',
        };
      });
    }
    return [];
  }, [temporadaTablaSeleccionada, tablaActualOrdenada, temporadaArchivadaVista, jugadores]);

  const tablaFiltrada = useMemo(() => {
    const q = busquedaTabla.trim().toLowerCase();
    if (!q) return filasTablaActiva;
    return filasTablaActiva.filter((f) => (f.nombre || '').toLowerCase().includes(q));
  }, [filasTablaActiva, busquedaTabla]);

  const totalPaginasTabla = Math.max(1, Math.ceil(tablaFiltrada.length / ITEMS_POR_PAGINA_TABLA));

  useEffect(() => {
    if (paginaTabla > totalPaginasTabla) {
      setPaginaTabla(totalPaginasTabla);
    }
  }, [paginaTabla, totalPaginasTabla]);

  const tablaPaginada = useMemo(() => {
    const inicio = (paginaTabla - 1) * ITEMS_POR_PAGINA_TABLA;
    return tablaFiltrada.slice(inicio, inicio + ITEMS_POR_PAGINA_TABLA);
  }, [tablaFiltrada, paginaTabla]);

  // --- PLANTEL FILTRADO ---
  const plantelFiltrado = useMemo(() => {
    const q = busquedaPlantel.trim().toLowerCase();
    let base = [...jugadores];

    if (!esMaster || filtroEstadoPlantel === 'activos') {
      base = base.filter((j) => j.activo !== false);
    } else if (filtroEstadoPlantel === 'inactivos') {
      base = base.filter((j) => j.activo === false);
    }

    base.sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b)));

    if (!q) return base;
    return base.filter(
      (j) =>
        nombreCompleto(j).toLowerCase().includes(q) ||
        (j.telefono || '').toLowerCase().includes(q) ||
        (j.posicion || '').toLowerCase().includes(q)
    );
  }, [jugadores, busquedaPlantel, esMaster, filtroEstadoPlantel]);

  // --- HISTORIAL FILTRADO POR TEMPORADA + PAGINADO ---
  const historialFiltradoPorTemporada = useMemo(() => {
    if (temporadaHistorialFiltro === 'todas') return historial;
    const numTemp = Number(temporadaHistorialFiltro);
    return historial.filter((h) => (Number(h.temporada) || 1) === numTemp);
  }, [historial, temporadaHistorialFiltro]);

  const totalPaginasHistorial = Math.max(
    1,
    Math.ceil(historialFiltradoPorTemporada.length / ITEMS_POR_PAGINA_HISTORIAL)
  );

  useEffect(() => {
    if (paginaHistorial > totalPaginasHistorial) {
      setPaginaHistorial(totalPaginasHistorial);
    }
  }, [paginaHistorial, totalPaginasHistorial]);

  const historialPaginado = useMemo(() => {
    const inicio = (paginaHistorial - 1) * ITEMS_POR_PAGINA_HISTORIAL;
    return historialFiltradoPorTemporada.slice(inicio, inicio + ITEMS_POR_PAGINA_HISTORIAL);
  }, [historialFiltradoPorTemporada, paginaHistorial]);

  const numerosDeTemporadasDisponibles = useMemo(() => {
    const setNums = new Set([temporadaActualNum]);
    temporadasArchivadas.forEach((t) => setNums.add(Number(t.numero)));
    historial.forEach((h) => setNums.add(Number(h.temporada) || 1));
    return Array.from(setNums).sort((a, b) => b - a);
  }, [temporadaActualNum, temporadasArchivadas, historial]);

  // --- PERMISOS DE EDICIÓN DE FICHA ---
  // Jugador: solo su propia línea | Admin y Master: en todas las líneas
  const puedeEditarFicha = (jugadorId) => {
    if (!usuarioAuth) return false;
    return usuarioAuth.uid === jugadorId || esAdminOMaster;
  };

  const abrirModalEditarFicha = (jugador) => {
    if (!puedeEditarFicha(jugador.id)) {
      mostrarNotif('Solo podés editar tus propios datos personales.');
      return;
    }
    const mailAutocompletado = obtenerMailRealDeJugador(jugador, usuarioAuth);
    const usuarioLimpio =
      jugador.usuario && !jugador.usuario.includes('@')
        ? jugador.usuario
        : jugador.usuario
        ? jugador.usuario.split('@')[0]
        : '';

    setJugadorEditandoId(jugador.id);
    setFormUsuario(usuarioLimpio);
    setFormMail(mailAutocompletado);
    setFormNombre(jugador.nombre || '');
    setFormApellido(jugador.apellido || '');
    setFormTelefono(jugador.telefono || '');
    setFormFechaNac(jugador.fechaNacimiento || '1995-01-01');
    setFormPosicion(jugador.posicion || 'Sin definir');
    setFormFotoUrl(jugador.fotoUrl || '');
    setMensajeVerificacionMail('');
    setModalEditarAbierto(true);
  };

  const guardarFicha = async (e) => {
    e.preventDefault();
    if (!jugadorEditandoId || !puedeEditarFicha(jugadorEditandoId)) return;

    const mailLimpio = formMail.trim().toLowerCase();
    if (mailLimpio && !esEmailReal(mailLimpio)) {
      mostrarNotif('Ingresá un formato de correo válido (ej. nombre@gmail.com)');
      return;
    }

    setGuardandoFicha(true);
    try {
      const esMiPropiaFicha = usuarioAuth && jugadorEditandoId === usuarioAuth.uid;
      const jugActual = getJugador(jugadorEditandoId);
      const mailAnterior = obtenerMailRealDeJugador(jugActual, usuarioAuth);
      const cambioMail = mailLimpio !== mailAnterior;

      const payload = {
        usuario: limpiarUsuarioInput(formUsuario) || jugActual?.usuario || '',
        mail: mailLimpio,
        nombre: formNombre.trim(),
        apellido: formApellido.trim(),
        telefono: formTelefono.trim(),
        fechaNacimiento: formFechaNac,
        posicion: formPosicion,
        fotoUrl: formFotoUrl || '',
      };

      if (cambioMail) {
        payload.mailVerificado = false;
      }

      // Si es el propio usuario y actualizó/agregó un mail real, lo sincronizamos también en Firebase Auth
      if (esMiPropiaFicha && mailLimpio && cambioMail && auth.currentUser) {
        try {
          await updateEmail(auth.currentUser, mailLimpio);
          payload.email = mailLimpio;
        } catch {
          // Si Auth pide relogin reciente para cambiar el email de acceso, igual guardamos el mail en su ficha
        }
      }

      await updateDoc(doc(db, 'jugadores', jugadorEditandoId), payload);
      mostrarNotif('Ficha actualizada correctamente');
      setModalEditarAbierto(false);
    } catch (err) {
      console.error(err);
      mostrarNotif('No tenés permiso o hubo un error al guardar');
    } finally {
      setGuardandoFicha(false);
    }
  };

  // --- VERIFICADOR DE MAIL EN "MI FICHA" ---
  const enviarCorreoVerificacionMail = async () => {
    if (!auth.currentUser || jugadorEditandoId !== usuarioAuth?.uid) return;
    const mailLimpio = formMail.trim().toLowerCase();
    if (!esEmailReal(mailLimpio)) {
      setMensajeVerificacionMail('Primero escribí un correo electrónico real válido.');
      return;
    }

    setEnviandoVerificacion(true);
    setMensajeVerificacionMail('');
    try {
      // Si el email en Auth todavía era @futbolmessi.app, lo actualizamos al mail real antes de verificar
      if (auth.currentUser.email !== mailLimpio) {
        await updateEmail(auth.currentUser, mailLimpio);
        await updateDoc(doc(db, 'jugadores', auth.currentUser.uid), {
          mail: mailLimpio,
          email: mailLimpio,
          mailVerificado: false,
        });
      }
      await sendEmailVerification(auth.currentUser);
      setMensajeVerificacionMail(
        `✅ Te enviamos un correo de verificación a ${mailLimpio}. Abrí el link que recibiste y luego tocá "Ya confirmé el link".`
      );
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/requires-recent-login') {
        setMensajeVerificacionMail(
          'Por seguridad, cerrá sesión, volvé a ingresar y tocá "Verificar mail" para enviar el correo.'
        );
      } else if (err.code === 'auth/email-already-in-use') {
        setMensajeVerificacionMail('Ese correo electrónico ya está asociado a otra cuenta.');
      } else {
        setMensajeVerificacionMail('No se pudo enviar el correo de verificación. Revisá que el mail sea correcto.');
      }
    } finally {
      setEnviandoVerificacion(false);
    }
  };

  const comprobarEstadoVerificacionMail = async () => {
    if (!auth.currentUser) return;
    setChequeandoVerificacion(true);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await updateDoc(doc(db, 'jugadores', auth.currentUser.uid), {
          mailVerificado: true,
        });
        setMensajeVerificacionMail('✅ ¡Mail verificado con éxito!');
        mostrarNotif('¡Correo electrónico verificado!');
      } else {
        setMensajeVerificacionMail(
          'Todavía figura pendiente. Revisá tu bandeja de entrada o spam y hacé clic en el enlace recibido.'
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setChequeandoVerificacion(false);
    }
  };

  // --- GESTIÓN MASTER: ROLES, ACTIVAR/DESACTIVAR Y BLANQUEO DE CLAVE ---
  const cambiarRolUsuario = async (jugador, nuevoRol) => {
    if (!esMaster) return;
    if (jugador.rol === 'master') {
      mostrarNotif('No se puede quitar el rol Master al creador.');
      return;
    }
    try {
      await updateDoc(doc(db, 'jugadores', jugador.id), { rol: nuevoRol });
      mostrarNotif(`${nombreCompleto(jugador)} ahora tiene rol: ${nuevoRol.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al cambiar el rol');
    }
  };

  const toggleEstadoUsuario = async (jugador) => {
    if (!esMaster || jugador.rol === 'master') return;
    const nuevoEstado = jugador.activo === false ? true : false;
    try {
      await updateDoc(doc(db, 'jugadores', jugador.id), {
        activo: nuevoEstado,
      });
      mostrarNotif(
        nuevoEstado
          ? `Usuario ${nombreCompleto(jugador)} reactivado`
          : `Usuario ${nombreCompleto(jugador)} desactivado`
      );
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al cambiar el estado del usuario');
    }
  };

  const abrirModalBlanqueo = (jugador) => {
    if (!esMaster) return;
    setModalBlanqueoJugador(jugador);
    setClaveTemporalMaster('futbol123');
  };

  const confirmarBlanqueoClaveMaster = async (e) => {
    e.preventDefault();
    if (!esMaster || !modalBlanqueoJugador) return;
    if (claveTemporalMaster.trim().length < 6) {
      mostrarNotif('La clave temporal debe tener al menos 6 caracteres');
      return;
    }

    setGuardandoBlanqueo(true);
    try {
      const mailReal = obtenerMailRealDeJugador(modalBlanqueoJugador, null);
      if (mailReal) {
        try {
          await sendPasswordResetEmail(auth, mailReal);
        } catch {
          // Continúa con el marcado en ficha
        }
      }

      await updateDoc(doc(db, 'jugadores', modalBlanqueoJugador.id), {
        blanqueoPendiente: true,
        claveTemporalAsignada: claveTemporalMaster.trim(),
      });

      mostrarNotif(
        mailReal
          ? `Se envió correo de recuperación y se activó el blanqueo`
          : `Blanqueo activado para ${nombreCompleto(modalBlanqueoJugador)}`
      );
      setModalBlanqueoJugador(null);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al registrar el blanqueo de contraseña');
    } finally {
      setGuardandoBlanqueo(false);
    }
  };

  // --- CONVOCATORIA ---
  const anotarJugadorPorId = async (idJugador) => {
    if (!idJugador || !partido) return;
    if (idJugador !== usuarioAuth.uid && !esAdminOMaster) {
      mostrarNotif('Solo podés anotarte a vos mismo.');
      return;
    }

    const jugador = getJugador(idJugador);
    if (!jugador || jugador.activo === false) return;

    const titIds = partido.titularesIds || [];
    const supIds = partido.suplentesIds || [];
    if (titIds.includes(idJugador) || supIds.includes(idJugador)) return;

    const partidoRef = doc(db, 'partidos_activos', partido.id);
    try {
      if (titIds.length < cupoTitulares) {
        await updateDoc(partidoRef, {
          titularesIds: [...titIds, idJugador],
          equipoAIds: [],
          equipoBIds: [],
        });
        mostrarNotif(`¡${nombreCompleto(jugador)} entró a los titulares! (#${titIds.length + 1})`);
      } else {
        await updateDoc(partidoRef, {
          suplentesIds: [...supIds, idJugador],
        });
        mostrarNotif(`${nombreCompleto(jugador)} pasó a suplentes (#${supIds.length + 1})`);
      }
      setJugadorParaSumarAdmin('');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al anotar en la lista');
    }
  };

  const darDeBajaPorId = async (idJugador) => {
    if (!partido) return;
    if (idJugador !== usuarioAuth.uid && !esAdminOMaster) {
      mostrarNotif('Solo podés darte de baja a vos mismo.');
      return;
    }

    const jugador = getJugador(idJugador);
    let nuevosTitulares = [...(partido.titularesIds || [])];
    let nuevosSuplentes = [...(partido.suplentesIds || [])];
    let mensaje = `${jugador ? nombreCompleto(jugador) : 'Jugador'} salió de la lista.`;

    if (nuevosTitulares.includes(idJugador)) {
      nuevosTitulares = nuevosTitulares.filter((tid) => tid !== idJugador);
      while (nuevosTitulares.length < cupoTitulares && nuevosSuplentes.length > 0) {
        const primerSuplenteId = nuevosSuplentes.shift();
        const suplenteObj = getJugador(primerSuplenteId);
        nuevosTitulares.push(primerSuplenteId);
        mensaje += ` ¡Subió ${suplenteObj ? nombreCompleto(suplenteObj) : 'un suplente'} a titular!`;
      }
    } else {
      nuevosSuplentes = nuevosSuplentes.filter((sid) => sid !== idJugador);
    }

    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        titularesIds: nuevosTitulares,
        suplentesIds: nuevosSuplentes,
        equipoAIds: (partido.equipoAIds || []).filter((eid) => eid !== idJugador),
        equipoBIds: (partido.equipoBIds || []).filter((eid) => eid !== idJugador),
      });
      mostrarNotif(mensaje);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al actualizar la lista');
    }
  };

  const guardarInfoPartido = async () => {
    if (!esAdminOMaster || !partido) return;
    const nuevaModalidad = Number(tempJugadoresPorEquipo) || 7;
    const nuevoCupoMax = nuevaModalidad * 2;
    const nuevoValorCancha = Number(tempValorCancha) || 0;
    const fechaFormateada = formatearFechaLarga(tempFechaISO, tempHora);

    let titIds = [...(partido.titularesIds || [])];
    let supIds = [...(partido.suplentesIds || [])];

    if (titIds.length > nuevoCupoMax) {
      const excedentes = titIds.slice(nuevoCupoMax);
      titIds = titIds.slice(0, nuevoCupoMax);
      supIds = [...excedentes, ...supIds];
    } else if (titIds.length < nuevoCupoMax && supIds.length > 0) {
      const faltan = nuevoCupoMax - titIds.length;
      const suben = supIds.slice(0, faltan);
      supIds = supIds.slice(faltan);
      titIds = [...titIds, ...suben];
    }

    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        fechaISO: tempFechaISO,
        hora: tempHora,
        fecha: fechaFormateada,
        cancha: tempCancha.trim() || partido.cancha,
        ubicacionMaps: tempUbicacionMaps.trim(),
        jugadoresPorEquipo: nuevaModalidad,
        valorCancha: nuevoValorCancha,
        titularesIds: titIds,
        suplentesIds: supIds,
        equipoAIds: [],
        equipoBIds: [],
      });
      setEditandoPartido(false);
      mostrarNotif(`Partido actualizado: Fútbol ${nuevaModalidad} (${nuevoCupoMax} titulares)`);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar cambios del partido');
    }
  };

  const abrirBuscadorMaps = (canchaStr, ubicStr) => {
    const busqueda = (ubicStr || canchaStr || 'Cancha de futbol').trim();
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busqueda)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const copiarListaWhatsApp = () => {
    if (!partido) return;
    const tituloFecha = partido.fechaISO
      ? formatearFechaLarga(partido.fechaISO, partido.hora)
      : partido.fecha;
    const urlMaps = construirUrlMaps(partido.cancha, partido.ubicacionMaps);

    let texto = `⚽ *${(configGrupo.nombreGrupo || `FÚTBOL ${jugadoresPorEquipo}`).toUpperCase()} (TEMPORADA ${temporadaActualNum}) - ${tituloFecha.toUpperCase()}*\n`;
    texto += `📍 ${partido.cancha} (Cancha de ${jugadoresPorEquipo})\n`;
    if (valorTotalCancha > 0) {
      texto += `💰 Cancha: ${formatearMoneda(valorTotalCancha)} (*${formatearMoneda(valorPorJugador)} c/u*)\n`;
    }
    if (urlMaps) {
      texto += `🗺️ Ubicación: ${urlMaps}\n`;
    }
    texto += `\n*TITULARES (${titulares.length}/${cupoTitulares}):*\n`;
    for (let i = 0; i < cupoTitulares; i++) {
      if (titulares[i]) {
        const pos = POS_CONFIG[titulares[i].posicion]?.abbr || '';
        texto += `${i + 1}. ${nombreCompleto(titulares[i])} (${pos})\n`;
      } else {
        texto += `${i + 1}. \n`;
      }
    }
    if (suplentes.length > 0) {
      texto += `\n*SUPLENTES:*\n`;
      suplentes.forEach((s, idx) => {
        const pos = POS_CONFIG[s.posicion]?.abbr || '';
        texto += `${idx + 1}. ${nombreCompleto(s)} (${pos})\n`;
      });
    }
    navigator.clipboard.writeText(texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
    mostrarNotif('Lista, valor y ubicación copiados para WhatsApp');
  };

  // --- ARMADOR INTELIGENTE DE EQUIPOS ---
  const armarEquiposBalanceados = async () => {
    if (!esAdminOMaster || titulares.length < 2 || !partido) return;

    const grupos = {
      Arquero: [],
      Defensor: [],
      Mediocampista: [],
      Delantero: [],
      'Sin definir': [],
    };

    titulares.forEach((j) => {
      const pos = grupos[j.posicion] ? j.posicion : 'Sin definir';
      grupos[pos].push(j);
    });

    Object.keys(grupos).forEach((pos) => {
      const desordenados = mezclarArrayReal(grupos[pos]);
      grupos[pos] = desordenados.sort((a, b) => {
        if ((b.puntos || 0) !== (a.puntos || 0)) return (b.puntos || 0) - (a.puntos || 0);
        const efA = a.pj > 0 ? a.puntos / a.pj : 0;
        const efB = b.pj > 0 ? b.puntos / b.pj : 0;
        return efB - efA;
      });
    });

    const eqA = [];
    const eqB = [];
    let ptsA = 0;
    let ptsB = 0;
    const maxPorEquipo = Math.ceil(titulares.length / 2);

    ['Arquero', 'Defensor', 'Mediocampista', 'Delantero', 'Sin definir'].forEach((pos) => {
      const lista = grupos[pos];
      for (let i = 0; i < lista.length; i += 2) {
        const j1 = lista[i];
        const j2 = lista[i + 1];

        if (j1 && j2) {
          if (ptsA <= ptsB && eqA.length < maxPorEquipo && eqB.length < maxPorEquipo) {
            eqA.push(j1);
            ptsA += j1.puntos || 0;
            eqB.push(j2);
            ptsB += j2.puntos || 0;
          } else if (eqB.length < maxPorEquipo && eqA.length < maxPorEquipo) {
            eqB.push(j1);
            ptsB += j1.puntos || 0;
            eqA.push(j2);
            ptsA += j2.puntos || 0;
          } else if (eqA.length < maxPorEquipo) {
            eqA.push(j1, j2);
            ptsA += (j1.puntos || 0) + (j2.puntos || 0);
          } else {
            eqB.push(j1, j2);
            ptsB += (j1.puntos || 0) + (j2.puntos || 0);
          }
        } else if (j1) {
          if (eqA.length < eqB.length) {
            eqA.push(j1);
            ptsA += j1.puntos || 0;
          } else if (eqB.length < eqA.length) {
            eqB.push(j1);
            ptsB += j1.puntos || 0;
          } else if (ptsA <= ptsB && eqA.length < maxPorEquipo) {
            eqA.push(j1);
            ptsA += j1.puntos || 0;
          } else {
            eqB.push(j1);
            ptsB += j1.puntos || 0;
          }
        }
      }
    });

    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        equipoAIds: eqA.map((j) => j.id),
        equipoBIds: eqB.map((j) => j.id),
      });
      mostrarNotif('Equipos balanceados por posición y puntos de tabla');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar los equipos en Firebase');
    }
  };

  const armarEquiposAzar = async () => {
    if (!esAdminOMaster || titulares.length < 2 || !partido) return;
    const prevA = (partido.equipoAIds || []).join(',');
    let mezclados = mezclarArrayReal(titulares);
    const mitad = Math.ceil(mezclados.length / 2);

    let intentos = 0;
    while (mezclados.slice(0, mitad).map((j) => j.id).join(',') === prevA && intentos < 6) {
      mezclados = mezclarArrayReal(titulares);
      intentos++;
    }

    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        equipoAIds: mezclados.slice(0, mitad).map((j) => j.id),
        equipoBIds: mezclados.slice(mitad).map((j) => j.id),
      });
      mostrarNotif('Equipos mezclados al azar');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al mezclar los equipos');
    }
  };

  const limpiarEquiposArmados = async () => {
    if (!esAdminOMaster || !partido) return;
    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        equipoAIds: [],
        equipoBIds: [],
      });
      mostrarNotif('Formaciones limpiadas. Todos volvieron a "Sin asignar"');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al limpiar los equipos');
    }
  };

  const moverJugadorDeEquipo = async (id, destino) => {
    if (!esAdminOMaster || !partido) return;
    let a = (partido.equipoAIds || []).filter((x) => x !== id);
    let b = (partido.equipoBIds || []).filter((x) => x !== id);
    if (destino === 'A') a.push(id);
    if (destino === 'B') b.push(id);
    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        equipoAIds: a,
        equipoBIds: b,
      });
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al mover al jugador');
    }
  };

  const reordenarEnEquipo = async (equipo, index, direccion) => {
    if (!esAdminOMaster || !partido) return;
    const campo = equipo === 'A' ? 'equipoAIds' : 'equipoBIds';
    const lista = [...(partido[campo] || [])];
    const nuevoIndex = index + direccion;
    if (nuevoIndex < 0 || nuevoIndex >= lista.length) return;

    [lista[index], lista[nuevoIndex]] = [lista[nuevoIndex], lista[index]];
    try {
      await updateDoc(doc(db, 'partidos_activos', partido.id), {
        [campo]: lista,
      });
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al cambiar la posición en la lista');
    }
  };

  // --- CERRAR FECHA Y SUMAR PUNTOS ---
  const cerrarPartido = async (resultado) => {
    if (!esAdminOMaster || equipoA.length === 0 || equipoB.length === 0 || !partido) return;

    const batch = writeBatch(db);
    const idsA = new Set(equipoA.map((j) => j.id));
    const idsB = new Set(equipoB.map((j) => j.id));

    jugadores.forEach((j) => {
      const enA = idsA.has(j.id);
      const enB = idsB.has(j.id);
      if (!enA && !enB) return;

      let gano = false;
      let empato = resultado === 'Empate';
      if (resultado === 'A' && enA) gano = true;
      if (resultado === 'B' && enB) gano = true;

      const nuevosPg = (j.pg || 0) + (gano ? 1 : 0);
      const nuevosPe = (j.pe || 0) + (empato ? 1 : 0);
      const nuevosPp = (j.pp || 0) + (!gano && !empato ? 1 : 0);

      batch.update(doc(db, 'jugadores', j.id), {
        pj: (j.pj || 0) + 1,
        pg: nuevosPg,
        pe: nuevosPe,
        pp: nuevosPp,
        puntos: nuevosPg * 3 + nuevosPe * 1,
      });
    });

    const fechaTexto = partido.fechaISO
      ? formatearFechaLarga(partido.fechaISO, partido.hora)
      : partido.fecha;

    const nuevoHistRef = doc(collection(db, 'historial_partidos'));
    batch.set(nuevoHistRef, {
      temporada: temporadaActualNum,
      fechaISO: partido.fechaISO || '',
      hora: partido.hora || '22:00',
      fecha: fechaTexto,
      cancha: partido.cancha,
      ubicacionMaps: partido.ubicacionMaps || '',
      jugadoresPorEquipo,
      valorCancha: valorTotalCancha,
      valorPorJugador,
      resultado,
      equipoA: equipoA.map((j) => ({ id: j.id, nombre: nombreCompleto(j), posicion: j.posicion })),
      equipoB: equipoB.map((j) => ({ id: j.id, nombre: nombreCompleto(j), posicion: j.posicion })),
      timestamp: Date.now(),
    });

    batch.delete(doc(db, 'partidos_activos', partido.id));

    await batch.commit();
    mostrarNotif(`¡Partido cerrado en Temporada ${temporadaActualNum}! Guardado en Historial`);
    setTemporadaHistorialFiltro(String(temporadaActualNum));
    setPaginaHistorial(1);
    setHistorialExpandidoId(nuevoHistRef.id);
    setActiveTab('historial');
  };

  // --- CERRAR TEMPORADA ACTUAL ---
  const cerrarYArchivarTemporada = async () => {
    if (!esMaster) return;

    const snapshotTabla = tablaActualOrdenada.map((j, idx) => ({
      id: j.id,
      puesto: idx + 1,
      nombre: nombreCompleto(j),
      posicionCancha: j.posicion || 'Sin definir',
      puntos: j.puntos || 0,
      pj: j.pj || 0,
      pg: j.pg || 0,
      pe: j.pe || 0,
      pp: j.pp || 0,
    }));

    const partidosDeEstaTemporada = historial.filter(
      (h) => (Number(h.temporada) || 1) === temporadaActualNum
    ).length;

    const batch = writeBatch(db);

    const archivoRef = doc(db, 'temporadas_archivadas', `temporada_${temporadaActualNum}`);
    batch.set(archivoRef, {
      numero: temporadaActualNum,
      nombre: `Temporada ${temporadaActualNum}`,
      cerradaAt: Date.now(),
      totalPartidos: partidosDeEstaTemporada,
      campeon: snapshotTabla[0]?.puntos > 0 ? snapshotTabla[0].nombre : '',
      tabla: snapshotTabla,
    });

    jugadores.forEach((j) => {
      batch.update(doc(db, 'jugadores', j.id), {
        pj: 0,
        pg: 0,
        pe: 0,
        pp: 0,
        puntos: 0,
      });
    });

    const siguienteTemp = temporadaActualNum + 1;
    batch.set(
      doc(db, 'configuracion', 'general'),
      {
        nombreGrupo: configGrupo.nombreGrupo || 'Liga Chiquimafia',
        logoUrl: configGrupo.logoUrl || '/logo-chiquimafia.jpg',
        temporadaActual: siguienteTemp,
      },
      { merge: true }
    );

    try {
      await batch.commit();
      setConfirmarCerrarTemporada(false);
      setTemporadaTablaSeleccionada('actual');
      setPaginaTabla(1);
      mostrarNotif(
        `¡Temporada ${temporadaActualNum} archivada! Comenzó la Temporada ${siguienteTemp}`
      );
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al cerrar la temporada. Revisá las reglas de Firestore.');
    }
  };

  const statsEquipoA = useMemo(() => {
    const pts = equipoA.reduce((acc, j) => acc + (j.puntos || 0), 0);
    const edades = equipoA.map((j) => calcularEdad(j.fechaNacimiento)).filter((e) => e !== null);
    const promEdad = edades.length ? Math.round(edades.reduce((a, b) => a + b, 0) / edades.length) : 0;
    const arqs = equipoA.filter((j) => j.posicion === 'Arquero').length;
    return { pts, promEdad, arqs };
  }, [equipoA]);

  const statsEquipoB = useMemo(() => {
    const pts = equipoB.reduce((acc, j) => acc + (j.puntos || 0), 0);
    const edades = equipoB.map((j) => calcularEdad(j.fechaNacimiento)).filter((e) => e !== null);
    const promEdad = edades.length ? Math.round(edades.reduce((a, b) => a + b, 0) / edades.length) : 0;
    const arqs = equipoB.filter((j) => j.posicion === 'Arquero').length;
    return { pts, promEdad, arqs };
  }, [equipoB]);

  // --- COMPONENTES UI REUTILIZABLES ---
  const AvatarJugador = ({ jugador, size = 'sm' }) => {
    const dims =
      size === 'lg'
        ? 'w-14 h-14 text-base'
        : size === 'md'
        ? 'w-11 h-11 text-xs'
        : 'w-7 h-7 text-[10px]';

    if (jugador?.fotoUrl) {
      return (
        <img
          src={jugador.fotoUrl}
          alt={nombreCompleto(jugador)}
          className={`${dims} rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100`}
        />
      );
    }
    return (
      <div
        className={`${dims} rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center border border-emerald-200 shrink-0`}
      >
        {obtenerIniciales(jugador)}
      </div>
    );
  };

  const BadgePosicion = ({ posicion }) => {
    const cfg = POS_CONFIG[posicion] || POS_CONFIG['Sin definir'];
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${cfg.bg} ${cfg.text} ${cfg.border}`}>
        {cfg.abbr}
      </span>
    );
  };

  const BadgeRol = ({ rol }) => {
    if (rol === 'master') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
          <Crown className="w-2.5 h-2.5" /> MASTER
        </span>
      );
    }
    if (rol === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-300 shrink-0">
          <ShieldCheck className="w-2.5 h-2.5" /> ADMIN
        </span>
      );
    }
    return null;
  };

  const ControlesPaginacion = ({ paginaActual, totalPaginas, onCambiarPagina, totalRegistros, labelItem }) => {
    if (totalPaginas <= 1) return null;
    return (
      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs text-slate-500">
          Página <strong className="text-slate-800">{paginaActual}</strong> de{' '}
          <strong className="text-slate-800">{totalPaginas}</strong> ({totalRegistros} {labelItem})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCambiarPagina(Math.max(1, paginaActual - 1))}
            disabled={paginaActual <= 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Anterior
          </button>
          <button
            type="button"
            onClick={() => onCambiarPagina(Math.min(totalPaginas, paginaActual + 1))}
            disabled={paginaActual >= totalPaginas}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition"
          >
            Siguiente
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  if (cargandoAuth) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 text-sm">
        Cargando {configGrupo.nombreGrupo}...
      </div>
    );
  }

  // --- LOGIN / REGISTRO / RECUPERACIÓN ---
  if (!usuarioAuth) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-800 via-emerald-700 to-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="text-center space-y-2">
            {configGrupo.logoUrl ? (
              <img
                src={configGrupo.logoUrl}
                alt={configGrupo.nombreGrupo}
                className="w-20 h-20 rounded-2xl object-cover mx-auto shadow-md border-2 border-emerald-100"
              />
            ) : (
              <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <Trophy className="w-9 h-9 text-emerald-600" />
              </div>
            )}
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{configGrupo.nombreGrupo}</h1>
            <p className="text-xs text-slate-500">
              {vistaAuth === 'registro'
                ? 'Creá tu usuario, completá tu ficha y anotate a los partidos'
                : vistaAuth === 'recuperar'
                ? 'Recuperación de contraseña por correo electrónico'
                : 'Iniciá sesión con tu usuario o mail'}
            </p>
          </div>

          {vistaAuth !== 'recuperar' && (
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setVistaAuth('login');
                  setAuthError('');
                  setAuthInfoMsg('');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  vistaAuth === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => {
                  setVistaAuth('registro');
                  setAuthError('');
                  setAuthInfoMsg('');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  vistaAuth === 'registro' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Crear Cuenta
              </button>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {vistaAuth === 'registro' && (
              <>
                <div className="flex flex-col items-center gap-2 pb-1">
                  <label className="relative cursor-pointer group">
                    {regFotoUrl ? (
                      <img
                        src={regFotoUrl}
                        alt="Vista previa"
                        className="w-20 h-20 rounded-full object-cover border-2 border-emerald-500 shadow-sm"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 group-hover:border-emerald-500 group-hover:text-emerald-600 transition">
                        <Camera className="w-6 h-6" />
                        <span className="text-[10px] font-semibold mt-0.5">Subir foto</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSeleccionarFotoRegistro}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-slate-400">Foto de perfil (opcional)</span>
                </div>

                {/* CAMPO USUARIO Y CAMPO MAIL SEPARADOS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Usuario *
                    </label>
                    <input
                      type="text"
                      required
                      value={regUsuario}
                      onChange={(e) => setRegUsuario(e.target.value)}
                      placeholder="Ej: Pedrito (sin espacios)"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mail <span className="text-slate-400 font-normal">(opcional)</span>
                    </label>
                    <input
                      type="email"
                      value={regMail}
                      onChange={(e) => setRegMail(e.target.value)}
                      placeholder="Ej: tuemail@gmail.com"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </>
            )}

            {vistaAuth !== 'registro' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {vistaAuth === 'recuperar'
                    ? 'Correo electrónico con el que te registraste *'
                    : 'Usuario o Mail *'}
                </label>
                <input
                  type="text"
                  required
                  value={authLoginInput}
                  onChange={(e) => setAuthLoginInput(e.target.value)}
                  placeholder={
                    vistaAuth === 'recuperar' ? 'Ej: tuemail@gmail.com' : 'Ej: Pedrito o tuemail@gmail.com'
                  }
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            {vistaAuth !== 'recuperar' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Contraseña (mínimo 6 caracteres) *
                  </label>
                  {vistaAuth === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVistaAuth('recuperar');
                        setAuthError('');
                        setAuthInfoMsg('');
                      }}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            {vistaAuth === 'recuperar' && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
                <p className="font-bold">¿Cómo funciona?</p>
                <p>
                  • Si cargaste un <strong>mail real</strong>, te enviamos un enlace/código de verificación a tu correo para crear una contraseña nueva.
                </p>
                <p>
                  • Si no cargaste mail, avisale al Master (Julián) para que te blanquee la clave.
                </p>
              </div>
            )}

            {vistaAuth === 'registro' && (
              <>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                    <input
                      type="text"
                      required
                      value={regNombre}
                      onChange={(e) => setRegNombre(e.target.value)}
                      placeholder="Ej: Julián"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
                    <input
                      type="text"
                      required
                      value={regApellido}
                      onChange={(e) => setRegApellido(e.target.value)}
                      placeholder="Ej: Álvarez"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Nacimiento *</label>
                    <input
                      type="date"
                      required
                      value={regFechaNac}
                      onChange={(e) => setRegFechaNac(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teléfono / WhatsApp <span className="text-slate-400 font-normal">(opcional)</span>
                    </label>
                    <input
                      type="tel"
                      value={regTelefono}
                      onChange={(e) => setRegTelefono(e.target.value)}
                      placeholder="Ej: 11 5555-1234"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Posición Preferida *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {POSICIONES.map((pos) => {
                      const activo = regPosicion === pos;
                      const cfg = POS_CONFIG[pos];
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setRegPosicion(pos)}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border text-left flex items-center justify-between transition ${
                            activo
                              ? `${cfg.bg} ${cfg.text} ${cfg.border} ring-2 ring-emerald-500/40`
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span>{pos}</span>
                          <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {authError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl font-medium">
                {authError}
              </div>
            )}

            {authInfoMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-3 rounded-xl font-medium">
                {authInfoMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={procesandoAuth}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold py-3 rounded-xl text-sm transition shadow-md flex items-center justify-center gap-2"
            >
              {vistaAuth === 'recuperar' ? <Mail className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
              {procesandoAuth
                ? 'Procesando...'
                : vistaAuth === 'registro'
                ? 'Registrarme y Entrar'
                : vistaAuth === 'recuperar'
                ? 'Enviar correo de verificación'
                : 'Iniciar Sesión'}
            </button>

            {vistaAuth === 'recuperar' && (
              <button
                type="button"
                onClick={() => {
                  setVistaAuth('login');
                  setAuthError('');
                  setAuthInfoMsg('');
                }}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                ← Volver a Iniciar Sesión
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  // --- PANTALLA BLOQUEADA SI LA CUENTA ESTÁ DESACTIVADA ---
  if (miPerfil && miPerfil.activo === false) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl text-center space-y-4 border border-slate-200">
          <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <UserX className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Cuenta Desactivada</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Tu usuario fue desactivado por el administrador del grupo. Si necesitás volver a ingresar, contactá al Master.
          </p>
          <button
            type="button"
            onClick={cerrarSesion}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-2.5 rounded-xl text-sm transition"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  // --- PANTALLA OBLIGATORIA DE NUEVA CONTRASEÑA SI EL MASTER LE BLANQUEÓ LA CLAVE ---
  if (miPerfil && miPerfil.blanqueoPendiente) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-800 via-emerald-700 to-slate-900 flex items-center justify-center p-4 font-sans">
        <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">Creá tu Nueva Contraseña</h2>
            <p className="text-xs text-slate-500">
              El administrador blanqueó tu clave. Elegí una nueva contraseña personal (mínimo 6 caracteres) para continuar.
            </p>
          </div>

          <form onSubmit={handleCompletarCambioClave} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nueva Contraseña *</label>
              <input
                type="password"
                required
                minLength={6}
                value={nuevaClaveUsuario}
                onChange={(e) => setNuevaClaveUsuario(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Repetir Nueva Contraseña *</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmarNuevaClaveUsuario}
                onChange={(e) => setConfirmarNuevaClaveUsuario(e.target.value)}
                placeholder="Repetí tu nueva clave"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {errorCambioClave && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl font-medium">
                {errorCambioClave}
              </div>
            )}

            <button
              type="submit"
              disabled={guardandoNuevaClave}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-sm transition"
            >
              {guardandoNuevaClave ? 'Guardando...' : 'Guardar Nueva Contraseña y Entrar'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tituloPartidoActual = partido
    ? partido.fechaISO
      ? formatearFechaLarga(partido.fechaISO, partido.hora)
      : partido.fecha
    : '';
  const enlaceMapsActual = partido ? construirUrlMaps(partido.cancha, partido.ubicacionMaps) : null;
  const pasoActualObj = pasosDeLaGuia[pasoGuia] || pasosDeLaGuia[0];
  const editandoMiPropiaFicha = Boolean(usuarioAuth && jugadorEditandoId === usuarioAuth.uid);
  const mailActualEsReal = esEmailReal(formMail.trim().toLowerCase());
  const mailYaVerificado = Boolean(
    editandoMiPropiaFicha &&
      mailActualEsReal &&
      (usuarioAuth?.emailVerified || miPerfil?.mailVerificado) &&
      formMail.trim().toLowerCase() === obtenerMailRealDeJugador(miPerfil, usuarioAuth)
  );

  // --- APLICACIÓN PRINCIPAL ---
  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-20 font-sans">
      {/* HEADER */}
      <header className="bg-emerald-700 text-white shadow-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={esMaster ? abrirModalLogo : undefined}
              className={`relative shrink-0 rounded-xl overflow-hidden ${
                esMaster ? 'cursor-pointer group' : 'cursor-default'
              }`}
              title={esMaster ? 'Cambiar logo y nombre del grupo' : configGrupo.nombreGrupo}
            >
              {configGrupo.logoUrl ? (
                <img
                  src={configGrupo.logoUrl}
                  alt={configGrupo.nombreGrupo}
                  className="w-12 h-12 object-cover rounded-xl border border-white/30 bg-white"
                />
              ) : (
                <div className="bg-white/20 p-2.5 rounded-xl">
                  <Trophy className="w-7 h-7 text-amber-300" />
                </div>
              )}
              {esMaster && (
                <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                  <Camera className="w-5 h-5 text-white" />
                </span>
              )}
            </button>

            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg leading-tight tracking-tight truncate">
                {configGrupo.nombreGrupo}
              </h1>
              <div className="flex items-center gap-1.5 text-emerald-100 text-xs mt-0.5">
                <span className="truncate">
                  Hola, {miPerfil ? miPerfil.nombre : usuarioAuth.email?.split('@')[0]}
                </span>
                <BadgeRol rol={miRol} />
              </div>
            </div>
          </div>

          {/* BOTONES DE LA DERECHA DE LA CABECERA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={abrirGuiaManualmente}
              className="bg-emerald-800 hover:bg-emerald-900 text-emerald-100 w-10 h-10 sm:w-auto sm:px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
              title="Ver guía de uso de la app"
            >
              <HelpCircle className="w-5 h-5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline">Guía</span>
            </button>

            {esMaster && (
              <button
                onClick={abrirModalLogo}
                className="bg-amber-400 hover:bg-amber-300 text-slate-900 w-10 h-10 sm:w-auto sm:px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
                title="Subir o cambiar logo del grupo"
              >
                <ImageIcon className="w-5 h-5 shrink-0" />
                <span className="hidden sm:inline">Logo</span>
              </button>
            )}

            {miPerfil && (
              <button
                onClick={() => abrirModalEditarFicha(miPerfil)}
                className="bg-emerald-800 hover:bg-emerald-900 text-emerald-100 h-10 w-10 sm:w-auto sm:pr-3 rounded-xl text-xs font-semibold flex items-center justify-center sm:gap-2 overflow-hidden border border-white/25 transition shadow-xs"
                title="Editar mis datos, mail y foto de perfil"
              >
                {miPerfil.fotoUrl ? (
                  <img
                    src={miPerfil.fotoUrl}
                    alt={miPerfil.nombre}
                    className="w-10 h-10 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 bg-emerald-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                    {obtenerIniciales(miPerfil)}
                  </div>
                )}
                <span className="hidden sm:inline">Mi Ficha</span>
              </button>
            )}

            <button
              onClick={cerrarSesion}
              className="bg-emerald-900/90 hover:bg-rose-600 text-white w-10 h-10 sm:w-auto sm:px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs"
              title="Cerrar sesión"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>

        {/* 5 TABS */}
        <div className="max-w-3xl mx-auto px-1 grid grid-cols-5 border-t border-emerald-600/60">
          <button
            onClick={() => setActiveTab('fecha')}
            className={`py-2.5 text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 transition ${
              activeTab === 'fecha'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Partido</span>
          </button>

          <button
            onClick={() => setActiveTab('equipos')}
            className={`py-2.5 text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 transition ${
              activeTab === 'equipos'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Equipos</span>
          </button>

          <button
            onClick={() => setActiveTab('tabla')}
            className={`py-2.5 text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 transition ${
              activeTab === 'tabla'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span>Tabla</span>
          </button>

          <button
            onClick={() => setActiveTab('historial')}
            className={`py-2.5 text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 transition ${
              activeTab === 'historial'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Historial ({historial.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('plantel')}
            className={`py-2.5 text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center justify-center gap-1 border-b-2 transition ${
              activeTab === 'plantel'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Plantel ({jugadoresActivos.length})</span>
          </button>
        </div>
      </header>

      {/* NOTIFICACIÓN FLOTANTE */}
      {notificacion && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-full shadow-lg text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notificacion}</span>
        </div>
      )}

      {/* CONTENIDO PRINCIPAL */}
      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* ================= TAB 1: PARTIDO ================= */}
        {activeTab === 'fecha' && (
          <>
            {cargandoPartidos ? (
              <div className="bg-white rounded-2xl p-8 text-center text-slate-400 text-sm border border-slate-200">
                Cargando convocatorias...
              </div>
            ) : !partido ? (
              <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center space-y-4">
                <div className="w-14 h-14 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                  <Calendar className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-bold text-slate-800 text-lg">No hay partidos en curso</h2>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Actualmente no hay ninguna convocatoria abierta para la <strong>Temporada {temporadaActualNum}</strong>.
                  </p>
                </div>
                {esAdminOMaster && (
                  <button
                    type="button"
                    onClick={abrirModalNuevoPartido}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    Abrir Nueva Convocatoria
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200 space-y-2.5">
                  {partidosActivos.length > 1 && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          indicePartidoActivo > 0 && setPartidoActivoId(partidosActivos[indicePartidoActivo - 1].id)
                        }
                        disabled={indicePartidoActivo <= 0}
                        className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <select
                        value={partido.id}
                        onChange={(e) => {
                          setPartidoActivoId(e.target.value);
                          setEditandoPartido(false);
                          setConfirmarEliminarPartido(false);
                        }}
                        className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 min-w-0"
                      >
                        {partidosActivos.map((p) => {
                          const fTxt = p.fechaISO ? formatearFechaLarga(p.fechaISO, p.hora) : p.fecha;
                          const cupoP = (Number(p.jugadoresPorEquipo) || 7) * 2;
                          return (
                            <option key={p.id} value={p.id}>
                              📅 {fTxt} · {p.cancha} ({(p.titularesIds || []).length}/{cupoP})
                            </option>
                          );
                        })}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          indicePartidoActivo < partidosActivos.length - 1 &&
                          setPartidoActivoId(partidosActivos[indicePartidoActivo + 1].id)
                        }
                        disabled={indicePartidoActivo >= partidosActivos.length - 1}
                        className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {partidosActivos.map((p) => {
                        const activo = partido.id === p.id;
                        const fCorta = p.fechaISO
                          ? formatearFechaLarga(p.fechaISO, '').split(' ').slice(0, 3).join(' ')
                          : p.fecha;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setPartidoActivoId(p.id);
                              setEditandoPartido(false);
                              setConfirmarEliminarPartido(false);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                              activo
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {fCorta} ({(p.titularesIds || []).length}/{(Number(p.jugadoresPorEquipo) || 7) * 2})
                          </button>
                        );
                      })}
                    </div>

                    {esAdminOMaster && (
                      <button
                        type="button"
                        onClick={abrirModalNuevoPartido}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition shrink-0 ml-auto"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nuevo Partido
                      </button>
                    )}
                  </div>
                </div>

                {/* TARJETA PRINCIPAL DEL PARTIDO */}
                <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
                  {!editandoPartido ? (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            Temporada {temporadaActualNum} · Fútbol {jugadoresPorEquipo}
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                            {jugadoresPorEquipo} vs {jugadoresPorEquipo}
                          </span>
                        </div>

                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2 pt-0.5">
                          <Clock className="w-5 h-5 text-emerald-600 shrink-0" />
                          <span>{tituloPartidoActual}</span>
                        </h2>

                        <div className="flex items-center gap-2 flex-wrap pt-0.5">
                          <p className="text-slate-700 font-medium text-sm flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                            <span>{partido.cancha}</span>
                          </p>

                          {enlaceMapsActual && (
                            <a
                              href={enlaceMapsActual}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1 rounded-lg transition"
                            >
                              <Navigation className="w-3 h-3" />
                              Ver en Google Maps
                            </a>
                          )}
                        </div>

                        {partido.ubicacionMaps &&
                          !partido.ubicacionMaps.startsWith('http://') &&
                          !partido.ubicacionMaps.startsWith('https://') && (
                            <p className="text-xs text-slate-500 pl-5">{partido.ubicacionMaps}</p>
                          )}

                        {valorTotalCancha > 0 && (
                          <div className="pt-1.5">
                            <div className="inline-flex items-center gap-2 flex-wrap bg-amber-50 border border-amber-200 text-amber-950 px-3 py-1.5 rounded-xl text-xs">
                              <DollarSign className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                Total cancha: <strong>{formatearMoneda(valorTotalCancha)}</strong>
                              </span>
                              <span className="text-amber-400">·</span>
                              <span className="font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                                {formatearMoneda(valorPorJugador)} por jugador ({cupoTitulares} jug.)
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {esAdminOMaster && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setTempFechaISO(partido.fechaISO || obtenerProximoJuevesISO());
                              setTempHora(partido.hora || '22:00');
                              setTempCancha(partido.cancha || '');
                              setTempUbicacionMaps(partido.ubicacionMaps || '');
                              setTempJugadoresPorEquipo(jugadoresPorEquipo);
                              setTempValorCancha(valorTotalCancha > 0 ? String(valorTotalCancha) : '');
                              setEditandoPartido(true);
                            }}
                            className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 rounded-lg transition"
                            title="Configurar fecha, cancha, valor y modalidad"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => setConfirmarEliminarPartido(true)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Cancelar esta convocatoria"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      <h3 className="font-bold text-sm text-slate-800">Configurar reserva de cancha, valor y modalidad</h3>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Tipo de Cancha (Cupo)
                          </label>
                          <select
                            value={tempJugadoresPorEquipo}
                            onChange={(e) => setTempJugadoresPorEquipo(Number(e.target.value))}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-emerald-50/40 text-slate-800"
                          >
                            {MODALIDADES.map((m) => (
                              <option key={m.jugadoresPorEquipo} value={m.jugadoresPorEquipo}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Día exacto</label>
                          <input
                            type="date"
                            value={tempFechaISO}
                            onChange={(e) => setTempFechaISO(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hora</label>
                          <input
                            type="time"
                            value={tempHora}
                            onChange={(e) => setTempHora(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Valor total de la cancha ($)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            value={tempValorCancha}
                            onChange={(e) => setTempValorCancha(e.target.value)}
                            placeholder="Ej: 84000"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-950">
                          {Number(tempValorCancha) > 0 ? (
                            <span>
                              Dividido {Number(tempJugadoresPorEquipo) * 2} titulares:{' '}
                              <strong className="text-emerald-800 text-sm">
                                {formatearMoneda(Math.round(Number(tempValorCancha) / (Number(tempJugadoresPorEquipo) * 2)))} c/u
                              </strong>
                            </span>
                          ) : (
                            <span className="text-slate-500">Ingresá el total para ver el costo por jugador</span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nombre de la Cancha / Predio
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={tempCancha}
                              onChange={(e) => setTempCancha(e.target.value)}
                              placeholder="Ej: Esquina Velez"
                              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => abrirBuscadorMaps(tempCancha, tempUbicacionMaps)}
                              className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              Buscar en Maps
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Ubicación fijada (pegá el link de Google Maps o escribí la dirección)
                          </label>
                          <input
                            type="text"
                            value={tempUbicacionMaps}
                            onChange={(e) => setTempUbicacionMaps(e.target.value)}
                            placeholder="Ej: https://maps.app.goo.gl/... o Av. Juan B. Justo 9200"
                            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          onClick={() => setEditandoPartido(false)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={guardarInfoPartido}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" /> Guardar Partido
                        </button>
                      </div>
                    </div>
                  )}

                  {confirmarEliminarPartido && (
                    <div className="mt-3 bg-rose-50 border border-rose-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-2">
                      <p className="text-xs text-rose-900 font-medium">
                        ¿Seguro que querés cancelar y borrar el partido del <strong>{tituloPartidoActual}</strong>?
                      </p>
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => setConfirmarEliminarPartido(false)}
                          className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                        >
                          No, mantener
                        </button>
                        <button
                          onClick={cancelarPartidoActivo}
                          className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-xs font-semibold"
                        >
                          Sí, cancelar partido
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex justify-between text-xs font-medium mb-1.5">
                      <span className="text-slate-600">
                        Cupo titulares (Fútbol {jugadoresPorEquipo}):{' '}
                        <strong className="text-slate-900">
                          {titulares.length} de {cupoTitulares}
                        </strong>
                      </span>
                      <span
                        className={
                          titulares.length >= cupoTitulares ? 'text-emerald-600 font-semibold' : 'text-amber-600'
                        }
                      >
                        {titulares.length >= cupoTitulares
                          ? '¡Lista completa!'
                          : `Faltan ${cupoTitulares - titulares.length}`}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          titulares.length >= cupoTitulares ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                        style={{ width: `${Math.min(100, (titulares.length / cupoTitulares) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* MI ACCIÓN RÁPIDA */}
                <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Tu asistencia para este partido</h3>
                      <p className="text-xs text-slate-500">
                        {estoyAnotado
                          ? 'Ya estás en la lista de esta fecha.'
                          : titulares.length < cupoTitulares
                          ? `Hay lugar disponible entre los ${cupoTitulares} titulares.`
                          : 'Cupo titular lleno: entrás como suplente.'}
                      </p>
                    </div>

                    {!estoyAnotado ? (
                      <button
                        onClick={() => anotarJugadorPorId(usuarioAuth.uid)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center gap-1.5 shrink-0 shadow-sm"
                      >
                        <UserPlus className="w-4 h-4" />
                        {titulares.length < cupoTitulares ? 'Anotarme' : 'Ir a Suplentes'}
                      </button>
                    ) : (
                      <button
                        onClick={() => darDeBajaPorId(usuarioAuth.uid)}
                        className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center gap-1.5 shrink-0"
                      >
                        <UserMinus className="w-4 h-4" />
                        Darse de baja
                      </button>
                    )}
                  </div>

                  {esAdminOMaster && (
                    <div className="pt-3 border-t border-slate-100">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-700 mb-1.5">
                        Panel {miRol.toUpperCase()}: Sumar a otro jugador manualmente
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={jugadorParaSumarAdmin}
                          onChange={(e) => setJugadorParaSumarAdmin(e.target.value)}
                          className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm min-w-0"
                        >
                          <option value="">Seleccionar jugador del plantel...</option>
                          {jugadoresNoAnotados.map((j) => (
                            <option key={j.id} value={j.id}>
                              {nombreCompleto(j)} ({j.posicion})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!jugadorParaSumarAdmin}
                          onClick={() => anotarJugadorPorId(jugadorParaSumarAdmin)}
                          className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold px-3.5 py-2 rounded-xl text-xs sm:text-sm transition shrink-0"
                        >
                          Sumar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* LISTA DE TITULARES */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="font-bold text-slate-800 text-sm">
                      Titulares ({titulares.length}/{cupoTitulares})
                    </h3>
                    <button
                      onClick={copiarListaWhatsApp}
                      className="flex items-center gap-1.5 text-xs font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 px-3 py-1.5 rounded-lg transition"
                    >
                      {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiado ? '¡Copiada!' : 'Copiar WhatsApp'}
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {Array.from({ length: cupoTitulares }).map((_, idx) => {
                      const jugador = titulares[idx];
                      const esMiFila = jugador?.id === usuarioAuth.uid;
                      const puedeBajarlo = jugador && (esMiFila || esAdminOMaster);

                      return (
                        <div
                          key={idx}
                          className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
                            esMiFila ? 'bg-emerald-50/60' : 'hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                                jugador ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            {jugador ? (
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <AvatarJugador jugador={jugador} size="sm" />
                                <span className="font-medium text-slate-800 text-sm truncate">
                                  {nombreCompleto(jugador)}{' '}
                                  {esMiFila && <span className="text-emerald-700 font-bold">(Vos)</span>}
                                </span>
                                <BadgePosicion posicion={jugador.posicion} />
                                <span className="text-[11px] text-slate-400">
                                  #{rankingMap[jugador.id] || '-'} ({jugador.puntos || 0} pts)
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-sm italic">Lugar disponible</span>
                            )}
                          </div>

                          {puedeBajarlo && (
                            <button
                              onClick={() => darDeBajaPorId(jugador.id)}
                              className="text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 transition shrink-0"
                            >
                              <UserMinus className="w-3.5 h-3.5" /> Bajar
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SUPLENTES */}
                {suplentes.length > 0 && (
                  <div className="bg-white rounded-2xl shadow-sm border border-amber-200 overflow-hidden">
                    <div className="px-4 py-3 bg-amber-50 border-b border-amber-200">
                      <h3 className="font-bold text-amber-900 text-sm">Lista de Espera / Suplentes ({suplentes.length})</h3>
                    </div>
                    <div className="divide-y divide-amber-100">
                      {suplentes.map((jugador, idx) => {
                        const esMiFila = jugador.id === usuarioAuth.uid;
                        const puedeBajarlo = esMiFila || esAdminOMaster;
                        return (
                          <div key={jugador.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold flex items-center justify-center shrink-0">
                                S{idx + 1}
                              </span>
                              <AvatarJugador jugador={jugador} size="sm" />
                              <span className="font-medium text-slate-800 text-sm truncate">
                                {nombreCompleto(jugador)}
                              </span>
                              <BadgePosicion posicion={jugador.posicion} />
                            </div>
                            {puedeBajarlo && (
                              <button
                                onClick={() => darDeBajaPorId(jugador.id)}
                                className="text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 shrink-0"
                              >
                                <UserMinus className="w-3.5 h-3.5" /> Bajar
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ================= TAB 2: ARMADOR DE EQUIPOS ================= */}
        {activeTab === 'equipos' && (
          <>
            {!partido ? (
              <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center space-y-3">
                <Shield className="w-10 h-10 text-slate-300 mx-auto" />
                <h2 className="font-bold text-slate-800 text-base">No hay ningún partido activo</h2>
                <p className="text-xs text-slate-500">
                  Abrí una convocatoria desde la solapa <strong>Partido</strong> para poder armar los equipos.
                </p>
              </div>
            ) : (
              <>
                {partidosActivos.length > 1 && (
                  <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200 flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-600 px-1">Partido:</span>
                    {partidosActivos.map((p) => {
                      const activo = partido.id === p.id;
                      const fTxt = p.fechaISO ? formatearFechaLarga(p.fechaISO, p.hora) : p.fecha;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPartidoActivoId(p.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            activo
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {fTxt} ({p.cancha})
                        </button>
                      );
                    })}
                  </div>
                )}

                {esAdminOMaster ? (
                  <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-slate-800 text-base">
                          Armador de Equipos · {tituloPartidoActual}
                        </h2>
                        <BadgeRol rol={miRol} />
                      </div>
                      <span className="text-xs text-slate-500">
                        Temporada {temporadaActualNum} · Fútbol {jugadoresPorEquipo} ({titulares.length}/{cupoTitulares})
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Podés armar los equipos automáticamente, volver a sortear al azar, limpiar todo o mover jugadores manualmente entre equipos y puestos.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={armarEquiposBalanceados}
                        disabled={titulares.length < 2}
                        className="flex-1 min-w-[200px] flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition shadow-sm"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                        Armado Parejo (Posición + Puntos)
                      </button>
                      <button
                        type="button"
                        onClick={armarEquiposAzar}
                        disabled={titulares.length < 2}
                        className="flex-1 min-w-[160px] flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition"
                      >
                        <Shuffle className="w-4 h-4 shrink-0" />
                        Mezclar al Azar
                      </button>
                      {(equipoA.length > 0 || equipoB.length > 0) && (
                        <button
                          type="button"
                          onClick={limpiarEquiposArmados}
                          className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 font-semibold py-2.5 px-3.5 rounded-xl text-xs sm:text-sm transition"
                          title="Vaciar ambos equipos"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Limpiar
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-200/70 border border-slate-300 rounded-2xl p-3.5 text-xs text-slate-600">
                    Solo los usuarios con rol <strong>Master</strong> o <strong>Admin</strong> pueden armar, mezclar, mover jugadores y cargar el resultado del partido.
                  </div>
                )}

                {/* SIN ASIGNAR */}
                {titulares.filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id))
                  .length > 0 && (
                  <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                      Sin asignar (
                      {
                        titulares.filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id))
                          .length
                      }
                      )
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {titulares
                        .filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id))
                        .map((j) => (
                          <div
                            key={j.id}
                            className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <AvatarJugador jugador={j} size="sm" />
                            <BadgePosicion posicion={j.posicion} />
                            <span className="font-medium">{nombreCompleto(j)}</span>
                            {esAdminOMaster && (
                              <div className="flex gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => moverJugadorDeEquipo(j.id, 'A')}
                                  className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold"
                                >
                                  A
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moverJugadorDeEquipo(j.id, 'B')}
                                  className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold"
                                >
                                  B
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* EQUIPOS A Y B */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl shadow-sm border-2 border-blue-200 overflow-hidden">
                    <div className="bg-blue-600 text-white px-4 py-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base">Equipo A (Claro)</h3>
                        <span className="text-xs bg-blue-700 px-2.5 py-1 rounded-full font-semibold">
                          {equipoA.length}/{jugadoresPorEquipo} jug · {statsEquipoA.pts} pts
                        </span>
                      </div>
                      {equipoA.length > 0 && (
                        <div className="flex gap-3 text-[11px] text-blue-100 mt-1">
                          <span>ARQ: {statsEquipoA.arqs}</span>
                          {statsEquipoA.promEdad > 0 && <span>Edad prom: {statsEquipoA.promEdad} años</span>}
                        </div>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 min-h-[200px]">
                      {equipoA.length === 0 ? (
                        <p className="text-slate-400 text-xs text-center py-12">Sin jugadores asignados</p>
                      ) : (
                        equipoA.map((j, idx) => (
                          <div key={j.id} className="px-3 py-2.5 flex items-center justify-between gap-1 text-sm">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-blue-600 w-4 shrink-0">{idx + 1}.</span>
                              <AvatarJugador jugador={j} size="sm" />
                              <span className="font-medium text-slate-800 truncate">{nombreCompleto(j)}</span>
                              <BadgePosicion posicion={j.posicion} />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] text-slate-400 font-medium mr-1 hidden sm:inline">
                                {j.puntos || 0}p
                              </span>
                              {esAdminOMaster && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => reordenarEnEquipo('A', idx, -1)}
                                    disabled={idx === 0}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                                    title="Subir puesto"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => reordenarEnEquipo('A', idx, 1)}
                                    disabled={idx === equipoA.length - 1}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                                    title="Bajar puesto"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moverJugadorDeEquipo(j.id, 'B')}
                                    className="inline-flex items-center gap-0.5 text-xs bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 px-2 py-0.5 rounded font-bold transition"
                                    title="Pasar al Equipo B"
                                  >
                                    <ArrowLeftRight className="w-3 h-3" /> B
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl shadow-sm border-2 border-rose-200 overflow-hidden">
                    <div className="bg-rose-600 text-white px-4 py-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base">Equipo B (Oscuro)</h3>
                        <span className="text-xs bg-rose-700 px-2.5 py-1 rounded-full font-semibold">
                          {equipoB.length}/{jugadoresPorEquipo} jug · {statsEquipoB.pts} pts
                        </span>
                      </div>
                      {equipoB.length > 0 && (
                        <div className="flex gap-3 text-[11px] text-rose-100 mt-1">
                          <span>ARQ: {statsEquipoB.arqs}</span>
                          {statsEquipoB.promEdad > 0 && <span>Edad prom: {statsEquipoB.promEdad} años</span>}
                        </div>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 min-h-[200px]">
                      {equipoB.length === 0 ? (
                        <p className="text-slate-400 text-xs text-center py-12">Sin jugadores asignados</p>
                      ) : (
                        equipoB.map((j, idx) => (
                          <div key={j.id} className="px-3 py-2.5 flex items-center justify-between gap-1 text-sm">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-rose-600 w-4 shrink-0">{idx + 1}.</span>
                              <AvatarJugador jugador={j} size="sm" />
                              <span className="font-medium text-slate-800 truncate">{nombreCompleto(j)}</span>
                              <BadgePosicion posicion={j.posicion} />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] text-slate-400 font-medium mr-1 hidden sm:inline">
                                {j.puntos || 0}p
                              </span>
                              {esAdminOMaster && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => reordenarEnEquipo('B', idx, -1)}
                                    disabled={idx === 0}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                                    title="Subir puesto"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => reordenarEnEquipo('B', idx, 1)}
                                    disabled={idx === equipoB.length - 1}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 rounded hover:bg-slate-100"
                                    title="Bajar puesto"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moverJugadorDeEquipo(j.id, 'A')}
                                    className="inline-flex items-center gap-0.5 text-xs bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 px-2 py-0.5 rounded font-bold transition"
                                    title="Pasar al Equipo A"
                                  >
                                    <ArrowLeftRight className="w-3 h-3" /> A
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* CARGAR RESULTADO */}
                {esAdminOMaster && equipoA.length > 0 && equipoB.length > 0 && (
                  <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-3">
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-amber-400" />
                      <h3 className="font-bold text-base">
                        Cargar Resultado · Temporada {temporadaActualNum}
                      </h3>
                    </div>
                    <p className="text-slate-300 text-xs">
                      Marcá quién ganó o si empataron en <strong>{tituloPartidoActual}</strong>. Suma +3 pts al ganador, +1 pt por empate y guarda la formación en el historial de la <strong>Temporada {temporadaActualNum}</strong>.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <button
                        onClick={() => cerrarPartido('A')}
                        className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-4 rounded-xl text-sm transition"
                      >
                        Ganó Equipo A (+3)
                      </button>
                      <button
                        onClick={() => cerrarPartido('Empate')}
                        className="bg-slate-700 hover:bg-slate-600 text-white font-bold py-3 px-4 rounded-xl text-sm transition"
                      >
                        Empate (+1 c/u)
                      </button>
                      <button
                        onClick={() => cerrarPartido('B')}
                        className="bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 px-4 rounded-xl text-sm transition"
                      >
                        Ganó Equipo B (+3)
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ================= TAB 3: TABLA POR TEMPORADA ================= */}
        {activeTab === 'tabla' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-bold text-slate-800 text-base">
                    {temporadaTablaSeleccionada === 'actual'
                      ? `Tabla · Temporada ${temporadaActualNum} (En curso)`
                      : `Tabla Final · Temporada ${temporadaTablaSeleccionada}`}
                  </h2>
                  <p className="text-xs text-slate-500">Victoria: 3 pts · Empate: 1 pt · Derrota: 0 pts</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={temporadaTablaSeleccionada}
                    onChange={(e) => {
                      setTemporadaTablaSeleccionada(e.target.value);
                      setPaginaTabla(1);
                      setConfirmarCerrarTemporada(false);
                    }}
                    className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="actual">🏆 Temporada {temporadaActualNum} (En curso)</option>
                    {temporadasArchivadas.map((t) => (
                      <option key={t.id} value={String(t.numero)}>
                        📁 Temporada {t.numero} (Finalizada{t.campeon ? ` · 🥇 ${t.campeon}` : ''})
                      </option>
                    ))}
                  </select>

                  {esMaster && temporadaTablaSeleccionada === 'actual' && (
                    <button
                      onClick={() => setConfirmarCerrarTemporada(true)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl transition shrink-0"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Cerrar Temporada {temporadaActualNum}
                    </button>
                  )}
                </div>
              </div>

              {temporadaArchivadaVista && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap text-xs text-amber-950">
                  <span>
                    Archivo histórico de la <strong>Temporada {temporadaArchivadaVista.numero}</strong> (
                    {temporadaArchivadaVista.totalPartidos || 0} partidos disputados)
                  </span>
                  {temporadaArchivadaVista.campeon && (
                    <span className="font-bold text-amber-900">
                      🥇 Campeón: {temporadaArchivadaVista.campeon}
                    </span>
                  )}
                </div>
              )}

              {filasTablaActiva.length > ITEMS_POR_PAGINA_TABLA && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busquedaTabla}
                    onChange={(e) => {
                      setBusquedaTabla(e.target.value);
                      setPaginaTabla(1);
                    }}
                    placeholder="Buscar jugador en la tabla..."
                    className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            {confirmarCerrarTemporada && esMaster && temporadaTablaSeleccionada === 'actual' && (
              <div className="bg-rose-50 border-b border-rose-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs text-rose-900 space-y-0.5">
                  <p className="font-bold">
                    ¿Cerrar la Temporada {temporadaActualNum} e iniciar la Temporada {temporadaActualNum + 1}?
                  </p>
                  <p className="text-rose-700">
                    La tabla actual quedará guardada para consultarla cuando quieran, y todos arrancarán la Temporada {temporadaActualNum + 1} con 0 puntos.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setConfirmarCerrarTemporada(false)}
                    className="px-3 py-1.5 bg-white text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={cerrarYArchivarTemporada}
                    className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold"
                  >
                    Sí, cerrar y archivar
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <th className="py-2.5 pl-4 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2">Jugador</th>
                    <th className="py-2.5 px-2 text-center font-bold text-slate-800">PTS</th>
                    <th className="py-2.5 px-2 text-center">PJ</th>
                    <th className="py-2.5 px-2 text-center text-emerald-700">PG</th>
                    <th className="py-2.5 px-2 text-center">PE</th>
                    <th className="py-2.5 px-2 text-center text-rose-600">PP</th>
                    <th className="py-2.5 pl-2 pr-4 text-right">% Ef.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {tablaPaginada.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                        No se encontraron jugadores.
                      </td>
                    </tr>
                  ) : (
                    tablaPaginada.map((fila) => {
                      const posReal = fila.posicionGlobal;
                      const efectividad = fila.pj > 0 ? Math.round((fila.puntos / (fila.pj * 3)) * 100) : 0;
                      let medalla = null;
                      if (posReal === 1 && fila.puntos > 0) medalla = '🥇';
                      if (posReal === 2 && fila.puntos > 0) medalla = '🥈';
                      if (posReal === 3 && fila.puntos > 0) medalla = '🥉';

                      return (
                        <tr key={fila.id} className={posReal === 1 && fila.puntos > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                          <td className="py-3 pl-4 pr-2 font-bold text-slate-500">{medalla || posReal}</td>
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <AvatarJugador jugador={{ nombre: fila.nombre, fotoUrl: fila.fotoUrl }} size="sm" />
                              <span className="font-semibold text-slate-800">{fila.nombre}</span>
                              <BadgePosicion posicion={fila.posicionCancha} />
                            </div>
                          </td>
                          <td className="py-3 px-2 text-center font-extrabold text-emerald-700 text-base">
                            {fila.puntos || 0}
                          </td>
                          <td className="py-3 px-2 text-center text-slate-600">{fila.pj || 0}</td>
                          <td className="py-3 px-2 text-center font-medium text-emerald-600">{fila.pg || 0}</td>
                          <td className="py-3 px-2 text-center text-slate-500">{fila.pe || 0}</td>
                          <td className="py-3 px-2 text-center text-rose-500">{fila.pp || 0}</td>
                          <td className="py-3 pl-2 pr-4 text-right text-xs font-medium text-slate-500">
                            {efectividad}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <ControlesPaginacion
              paginaActual={paginaTabla}
              totalPaginas={totalPaginasTabla}
              onCambiarPagina={setPaginaTabla}
              totalRegistros={tablaFiltrada.length}
              labelItem="jugadores"
            />
          </div>
        )}

        {/* ================= TAB 4: HISTORIAL DE PARTIDOS POR TEMPORADA ================= */}
        {activeTab === 'historial' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="font-bold text-slate-800 text-base">Historial de Partidos</h2>
                <p className="text-xs text-slate-500">
                  Consultá los partidos disputados filtrando por temporada
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={temporadaHistorialFiltro}
                  onChange={(e) => {
                    setTemporadaHistorialFiltro(e.target.value);
                    setPaginaHistorial(1);
                    setHistorialExpandidoId(null);
                  }}
                  className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                >
                  <option value="todas">Todas las temporadas ({historial.length})</option>
                  {numerosDeTemporadasDisponibles.map((numT) => {
                    const cant = historial.filter((h) => (Number(h.temporada) || 1) === numT).length;
                    return (
                      <option key={numT} value={String(numT)}>
                        Temporada {numT} ({cant})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {historialFiltradoPorTemporada.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <History className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-500">
                  No hay partidos registrados en esta selección.
                </p>
                <p className="text-xs text-slate-400">
                  Cuando se finalice un partido desde la pestaña Equipos aparecerá registrado acá.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-200">
                  {historialPaginado.map((h) => {
                    const expandido = historialExpandidoId === h.id;
                    const tempNum = Number(h.temporada) || 1;
                    return (
                      <div key={h.id} className="p-4 space-y-3 hover:bg-slate-50/50 transition">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                Temporada {tempNum}
                              </span>
                              <span className="text-xs font-bold text-slate-800">{h.fecha}</span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                                Fútbol {h.jugadoresPorEquipo || 7}
                              </span>
                            </div>

                            {h.cancha && (
                              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{h.cancha}</span>
                                {Number(h.valorCancha) > 0 && (
                                  <span className="text-slate-400">
                                    · {formatearMoneda(h.valorCancha)} ({formatearMoneda(h.valorPorJugador)} c/u)
                                  </span>
                                )}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                                h.resultado === 'A'
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : h.resultado === 'B'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-slate-100 text-slate-800 border-slate-300'
                              }`}
                            >
                              {h.resultado === 'A'
                                ? '🏆 Ganó Equipo A'
                                : h.resultado === 'B'
                                ? '🏆 Ganó Equipo B'
                                : '🤝 Empate'}
                            </span>

                            <button
                              type="button"
                              onClick={() => setHistorialExpandidoId(expandido ? null : h.id)}
                              className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition"
                            >
                              {expandido ? 'Ocultar' : 'Ver equipos'}
                            </button>
                          </div>
                        </div>

                        {!expandido ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                            <p className="truncate">
                              <strong className="text-blue-700">Equipo A:</strong>{' '}
                              {(h.equipoA || []).map((x) => (typeof x === 'string' ? x : x.nombre)).join(', ')}
                            </p>
                            <p className="truncate">
                              <strong className="text-rose-700">Equipo B:</strong>{' '}
                              {(h.equipoB || []).map((x) => (typeof x === 'string' ? x : x.nombre)).join(', ')}
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div
                              className={`rounded-xl border overflow-hidden ${
                                h.resultado === 'A' ? 'border-blue-400 bg-blue-50/20' : 'border-blue-200 bg-white'
                              }`}
                            >
                              <div className="bg-blue-600 text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
                                <span>Equipo A (Claro)</span>
                                <span>
                                  {h.resultado === 'A'
                                    ? 'GANADOR (+3 pts)'
                                    : h.resultado === 'Empate'
                                    ? 'EMPATE (+1 pt)'
                                    : '0 pts'}
                                </span>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {(h.equipoA || []).map((j, idx) => {
                                  const nombre = typeof j === 'string' ? j : j.nombre;
                                  const pos = typeof j === 'string' ? null : j.posicion;
                                  const jugActual = typeof j === 'object' && j.id ? getJugador(j.id) : null;
                                  return (
                                    <div key={idx} className="px-3 py-2 flex items-center justify-between text-xs">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-blue-600 w-4">{idx + 1}.</span>
                                        {jugActual && <AvatarJugador jugador={jugActual} size="sm" />}
                                        <span className="font-medium text-slate-800">{nombre}</span>
                                      </div>
                                      {pos && <BadgePosicion posicion={pos} />}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div
                              className={`rounded-xl border overflow-hidden ${
                                h.resultado === 'B' ? 'border-rose-400 bg-rose-50/20' : 'border-rose-200 bg-white'
                              }`}
                            >
                              <div className="bg-rose-600 text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
                                <span>Equipo B (Oscuro)</span>
                                <span>
                                  {h.resultado === 'B'
                                    ? 'GANADOR (+3 pts)'
                                    : h.resultado === 'Empate'
                                    ? 'EMPATE (+1 pt)'
                                    : '0 pts'}
                                </span>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {(h.equipoB || []).map((j, idx) => {
                                  const nombre = typeof j === 'string' ? j : j.nombre;
                                  const pos = typeof j === 'string' ? null : j.posicion;
                                  const jugActual = typeof j === 'object' && j.id ? getJugador(j.id) : null;
                                  return (
                                    <div key={idx} className="px-3 py-2 flex items-center justify-between text-xs">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-rose-600 w-4">{idx + 1}.</span>
                                        {jugActual && <AvatarJugador jugador={jugActual} size="sm" />}
                                        <span className="font-medium text-slate-800">{nombre}</span>
                                      </div>
                                      {pos && <BadgePosicion posicion={pos} />}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <ControlesPaginacion
                  paginaActual={paginaHistorial}
                  totalPaginas={totalPaginasHistorial}
                  onCambiarPagina={(nuevaPag) => {
                    setPaginaHistorial(nuevaPag);
                    setHistorialExpandidoId(null);
                  }}
                  totalRegistros={historialFiltradoPorTemporada.length}
                  labelItem="partidos"
                />
              </>
            )}
          </div>
        )}

        {/* ================= TAB 5: PLANTEL (TARJETAS UNIFORMES DE 2 RENGLONES) ================= */}
        {activeTab === 'plantel' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-bold text-slate-800 text-base">
                    Fichas y Contactos del Plantel ({jugadoresActivos.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {esMaster
                      ? 'Gestioná roles, blanqueo de claves, estado de cuentas y fichas.'
                      : esAdminOMaster
                      ? 'Consultá contactos del grupo o editá fichas de jugadores.'
                      : 'Buscá compañeros del grupo para invitarlos a jugar o editá tu propia ficha.'}
                  </p>
                </div>

                {esMaster && (
                  <select
                    value={filtroEstadoPlantel}
                    onChange={(e) => setFiltroEstadoPlantel(e.target.value)}
                    className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  >
                    <option value="activos">Activos ({jugadores.filter((j) => j.activo !== false).length})</option>
                    <option value="inactivos">
                      Desactivados ({jugadores.filter((j) => j.activo === false).length})
                    </option>
                    <option value="todos">Todos ({jugadores.length})</option>
                  </select>
                )}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaPlantel}
                  onChange={(e) => setBusquedaPlantel(e.target.value)}
                  placeholder="Buscar por nombre, teléfono o posición..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {plantelFiltrado.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  No se encontraron jugadores en esta vista.
                </p>
              ) : (
                plantelFiltrado.map((j) => {
                  const esMio = j.id === usuarioAuth.uid;
                  const editable = puedeEditarFicha(j.id);
                  const waNumero = limpiarTelefonoParaWhatsApp(j.telefono);
                  const estaDesactivado = j.activo === false;
                  const tieneControlesDerecha = (esMaster && j.rol !== 'master') || editable;

                  return (
                    <div
                      key={j.id}
                      className={`px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 min-h-[72px] ${
                        estaDesactivado
                          ? 'bg-rose-50/40 opacity-80'
                          : esMio
                          ? 'bg-emerald-50/50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* LADO IZQUIERDO: AVATAR + 2 RENGLONES UNIFORMES */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <AvatarJugador jugador={j} size="md" />
                        <div className="min-w-0 flex-1 space-y-1">
                          {/* RENGLÓN 1: NOMBRE APELLIDO (+ BADGE ROL SI TIENE) */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-800 text-sm truncate">
                              {nombreCompleto(j)} {esMio && <span className="text-emerald-700">(Vos)</span>}
                            </span>
                            <BadgeRol rol={j.rol} />
                            {estaDesactivado && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                INACTIVO
                              </span>
                            )}
                            {j.blanqueoPendiente && esMaster && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                TEMP: {j.claveTemporalAsignada}
                              </span>
                            )}
                          </div>

                          {/* RENGLÓN 2: POSICIÓN (BADGE) + TELÉFONO SI LO AGREGARON */}
                          <div className="flex items-center gap-2 flex-wrap min-h-[22px]">
                            <BadgePosicion posicion={j.posicion} />
                            {j.telefono && (
                              <>
                                <span className="inline-flex items-center gap-1 text-xs text-slate-600 font-medium">
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                  {j.telefono}
                                </span>
                                {waNumero && !esMio && !estaDesactivado && (
                                  <a
                                    href={`https://wa.me/${waNumero}?text=${encodeURIComponent(
                                      `Hola ${j.nombre}, ¿te sumás al partido de fútbol?`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded-md transition"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    WA
                                  </a>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* LADO DERECHO: RENGLÓN 1 SELECTOR DE ROL (SOLO MASTER) | RENGLÓN 2 ÍCONOS */}
                      {tieneControlesDerecha && (
                        <div className="flex flex-col items-end justify-center gap-1 shrink-0">
                          {/* RENGLÓN 1 DERECHA: SELECTOR DE ROL (SOLO MASTER Y NO EN SU PROPIA FILA) */}
                          {esMaster && j.rol !== 'master' && (
                            <select
                              value={j.rol || 'jugador'}
                              onChange={(e) => cambiarRolUsuario(j, e.target.value)}
                              className="border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold bg-white text-slate-700"
                              title="Cambiar rol (Jugador / Admin)"
                            >
                              <option value="jugador">Jugador</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}

                          {/* RENGLÓN 2 DERECHA: ÍCONOS SEGÚN PERMISOS DE ROL */}
                          <div className="flex items-center gap-1">
                            {esMaster && j.rol !== 'master' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => abrirModalBlanqueo(j)}
                                  className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 transition"
                                  title="Blanquear contraseña"
                                >
                                  <KeyRound className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => toggleEstadoUsuario(j)}
                                  className={`p-1.5 rounded-lg transition ${
                                    estaDesactivado
                                      ? 'text-emerald-700 hover:bg-emerald-50'
                                      : 'text-rose-600 hover:bg-rose-50'
                                  }`}
                                  title={estaDesactivado ? 'Reactivar usuario' : 'Desactivar usuario'}
                                >
                                  {estaDesactivado ? (
                                    <UserCheck className="w-4 h-4" />
                                  ) : (
                                    <UserX className="w-4 h-4" />
                                  )}
                                </button>
                              </>
                            )}

                            {editable && (
                              <button
                                onClick={() => abrirModalEditarFicha(j)}
                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                title="Editar ficha"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* ================= MODAL BLANQUEAR CLAVE (SOLO MASTER) ================= */}
      {modalBlanqueoJugador && esMaster && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-500" />
                Blanquear Contraseña
              </h3>
              <button
                onClick={() => setModalBlanqueoJugador(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={confirmarBlanqueoClaveMaster} className="space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Estás por blanquear la clave de <strong>{nombreCompleto(modalBlanqueoJugador)}</strong>.
              </p>

              {obtenerMailRealDeJugador(modalBlanqueoJugador, null) ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
                  Como tiene correo real cargado, al confirmar también se le enviará el enlace oficial de restablecimiento a su mail.
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                  Esta cuenta no tiene mail real cargado. Recordá además asignarle la clave temporal en{' '}
                  <strong>Firebase Console → Authentication</strong> si ya tenía una contraseña anterior, y pasale la clave de abajo para que al entrar elija una nueva.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clave temporal de referencia (mín. 6 caracteres)
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={claveTemporalMaster}
                  onChange={(e) => setClaveTemporalMaster(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalBlanqueoJugador(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoBlanqueo}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold"
                >
                  {guardandoBlanqueo ? 'Procesando...' : 'Confirmar Blanqueo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL DE GUÍA INTERACTIVA ================= */}
      {guiaAbierta && pasoActualObj && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  pasoActualObj.esAdminStep
                    ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                {pasoActualObj.badge}
              </span>

              <button
                type="button"
                onClick={cerrarGuia}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700 px-2 py-1 rounded-lg"
              >
                Omitir guía ✕
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                {pasoActualObj.titulo}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {pasoActualObj.descripcion}
              </p>

              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2">
                {pasoActualObj.puntos.map((punto, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        pasoActualObj.esAdminStep ? 'text-indigo-600' : 'text-emerald-600'
                      }`}
                    />
                    <span>{punto}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1">
              {pasosDeLaGuia.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => irAPasoGuia(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === pasoGuia
                      ? p.esAdminStep
                        ? 'w-6 bg-indigo-600'
                        : 'w-6 bg-emerald-600'
                      : 'w-2 bg-slate-300 hover:bg-slate-400'
                  }`}
                  title={`Ir al paso ${idx + 1}`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => irAPasoGuia(pasoGuia - 1)}
                disabled={pasoGuia === 0}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 disabled:opacity-35 transition"
              >
                ← Anterior
              </button>

              <span className="text-xs text-slate-400 font-medium">
                {pasoGuia + 1} / {pasosDeLaGuia.length}
              </span>

              {pasoGuia < pasosDeLaGuia.length - 1 ? (
                <button
                  type="button"
                  onClick={() => irAPasoGuia(pasoGuia + 1)}
                  className={`px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold transition shadow-sm ${
                    pasosDeLaGuia[pasoGuia + 1]?.esAdminStep
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  Siguiente →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={cerrarGuia}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition shadow-sm"
                >
                  ¡Entendido, empezar!
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR NUEVO PARTIDO */}
      {modalNuevoPartidoAbierto && esAdminOMaster && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-600" />
                Abrir Convocatoria · Temporada {temporadaActualNum}
              </h3>
              <button
                onClick={() => setModalNuevoPartidoAbierto(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={crearNuevoPartido} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Cancha *</label>
                  <select
                    value={nuevoJugadoresPorEquipo}
                    onChange={(e) => setNuevoJugadoresPorEquipo(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold bg-emerald-50/40"
                  >
                    {MODALIDADES.map((m) => (
                      <option key={m.jugadoresPorEquipo} value={m.jugadoresPorEquipo}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Día exacto *</label>
                  <input
                    type="date"
                    required
                    value={nuevoFechaISO}
                    onChange={(e) => setNuevoFechaISO(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hora *</label>
                  <input
                    type="time"
                    required
                    value={nuevoHora}
                    onChange={(e) => setNuevoHora(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor total de la cancha ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={nuevoValorCancha}
                    onChange={(e) => setNuevoValorCancha(e.target.value)}
                    placeholder="Ej: 84000"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-950">
                  {Number(nuevoValorCancha) > 0 ? (
                    <span>
                      Por jugador ({Number(nuevoJugadoresPorEquipo) * 2} tit.):{' '}
                      <strong className="text-emerald-800 text-sm">
                        {formatearMoneda(Math.round(Number(nuevoValorCancha) / (Number(nuevoJugadoresPorEquipo) * 2)))}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-slate-500">Opcional: calcula el valor por jugador</span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre de la Cancha *</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={nuevoCancha}
                    onChange={(e) => setNuevoCancha(e.target.value)}
                    placeholder="Ej: Esquina Velez"
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => abrirBuscadorMaps(nuevoCancha, nuevoUbicacionMaps)}
                    className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Maps
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ubicación fijada (link de Google Maps o dirección)
                </label>
                <input
                  type="text"
                  value={nuevoUbicacionMaps}
                  onChange={(e) => setNuevoUbicacionMaps(e.target.value)}
                  placeholder="https://maps.app.goo.gl/... o dirección"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalNuevoPartidoAbierto(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creandoPartido}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {creandoPartido ? 'Creando...' : 'Abrir Convocatoria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR FICHA PERSONAL + MAIL CON VERIFICADOR + TELÉFONO + FOTO */}
      {modalEditarAbierto && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900">
                {editandoMiPropiaFicha ? 'Mi Ficha y Verificación de Mail' : 'Editar Ficha de Jugador'}
              </h3>
              <button
                onClick={() => setModalEditarAbierto(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarFicha} className="space-y-3.5">
              <div className="flex flex-col items-center gap-2">
                <label className="relative cursor-pointer group">
                  {formFotoUrl ? (
                    <img
                      src={formFotoUrl}
                      alt="Foto perfil"
                      className="w-24 h-24 rounded-full object-cover border-2 border-emerald-500 shadow-sm"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-emerald-50 border-2 border-dashed border-emerald-300 flex flex-col items-center justify-center text-emerald-700">
                      <Camera className="w-7 h-7" />
                      <span className="text-[10px] font-bold mt-1">Subir Foto</span>
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 bg-emerald-600 text-white p-1.5 rounded-full shadow">
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSeleccionarFotoFicha}
                    className="hidden"
                  />
                </label>

                {formFotoUrl && (
                  <button
                    type="button"
                    onClick={() => setFormFotoUrl('')}
                    className="text-[11px] text-rose-600 hover:underline font-medium"
                  >
                    Quitar foto
                  </button>
                )}
              </div>

              {/* USUARIO Y MAIL (PRIVADO EN MI FICHA) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Usuario</label>
                  <input
                    type="text"
                    value={formUsuario}
                    onChange={(e) => setFormUsuario(e.target.value)}
                    placeholder="Ej: Pedrito"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mail <span className="text-slate-400 font-normal">(privado)</span>
                  </label>
                  <input
                    type="email"
                    value={formMail}
                    onChange={(e) => setFormMail(e.target.value)}
                    placeholder="Ej: tuemail@gmail.com"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* BLOQUE VERIFICADOR DE MAIL (VISIBLE EN MI PROPIA FICHA SI HAY UN MAIL CARGADO) */}
              {editandoMiPropiaFicha && formMail.trim() !== '' && (
                <div
                  className={`rounded-xl p-3 border text-xs space-y-2 ${
                    mailYaVerificado
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      {mailYaVerificado ? (
                        <>
                          <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          Mail verificado
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          Mail pendiente de verificación
                        </>
                      )}
                    </span>

                    {!mailYaVerificado && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={enviandoVerificacion}
                          onClick={enviarCorreoVerificacionMail}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] transition"
                        >
                          {enviandoVerificacion ? 'Enviando...' : 'Verificar mail'}
                        </button>
                        <button
                          type="button"
                          disabled={chequeandoVerificacion}
                          onClick={comprobarEstadoVerificacionMail}
                          className="p-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 transition"
                          title="Ya confirmé el link en mi correo"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${chequeandoVerificacion ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    )}
                  </div>

                  {mensajeVerificacionMail && (
                    <p className="text-[11px] leading-relaxed font-medium">{mensajeVerificacionMail}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={formNombre}
                    onChange={(e) => setFormNombre(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
                  <input
                    type="text"
                    required
                    value={formApellido}
                    onChange={(e) => setFormApellido(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Nacimiento *</label>
                  <input
                    type="date"
                    required
                    value={formFechaNac}
                    onChange={(e) => setFormFechaNac(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Teléfono / WhatsApp <span className="text-slate-400 font-normal">(opcional)</span>
                  </label>
                  <input
                    type="tel"
                    value={formTelefono}
                    onChange={(e) => setFormTelefono(e.target.value)}
                    placeholder="Ej: 11 5555-1234"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Posición Preferida *</label>
                <div className="grid grid-cols-2 gap-2">
                  {POSICIONES.map((pos) => {
                    const activo = formPosicion === pos;
                    const cfg = POS_CONFIG[pos];
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setFormPosicion(pos)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border text-left flex items-center justify-between transition ${
                          activo
                            ? `${cfg.bg} ${cfg.text} ${cfg.border} ring-2 ring-emerald-500/40`
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span>{pos}</span>
                        <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalEditarAbierto(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoFicha}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {guardandoFicha ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LOGO Y NOMBRE DEL GRUPO (SOLO MASTER) */}
      {modalLogoAbierto && esMaster && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-500" />
                Identidad del Grupo (Master)
              </h3>
              <button
                onClick={() => setModalLogoAbierto(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarLogoGrupo} className="space-y-4">
              <div className="flex flex-col items-center gap-2">
                <label className="relative cursor-pointer group">
                  {tempLogoUrl ? (
                    <img
                      src={tempLogoUrl}
                      alt="Logo grupo"
                      className="w-28 h-28 rounded-2xl object-cover border-2 border-emerald-500 shadow-md"
                    />
                  ) : (
                    <div className="w-28 h-28 rounded-2xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500">
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs font-bold mt-1">Subir Logo</span>
                    </div>
                  )}
                  <span className="absolute -bottom-2 -right-2 bg-emerald-600 text-white p-2 rounded-full shadow">
                    <Camera className="w-4 h-4" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSeleccionarLogoGrupo}
                    className="hidden"
                  />
                </label>

                {tempLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setTempLogoUrl('')}
                    className="text-xs text-rose-600 hover:underline font-medium pt-1"
                  >
                    Quitar logo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre del Grupo / Torneo
                </label>
                <input
                  type="text"
                  required
                  value={tempNombreGrupo}
                  onChange={(e) => setTempNombreGrupo(e.target.value)}
                  placeholder="Ej: Liga Chiquimafia"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalLogoAbierto(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoLogo}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {guardandoLogo ? 'Guardando...' : 'Guardar Logo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}