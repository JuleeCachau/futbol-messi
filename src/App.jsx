import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Trophy, Calendar, Shield, CheckCircle2, Copy, Check,
  Shuffle, Sparkles, Lock, Unlock, UserPlus, UserMinus, RotateCcw,
  Award, Clock, MapPin, Edit3, Save, X, UserCheck, Database
} from 'lucide-react';
import {
  collection, doc, onSnapshot, setDoc, addDoc, updateDoc,
  writeBatch, query, orderBy, getDoc
} from 'firebase/firestore';
import { db } from './firebase';

// PIN de administrador (podés cambiarlo acá)
const ADMIN_PIN = '159753';

const POSICIONES = ['Arquero', 'Defensor', 'Mediocampista', 'Delantero'];

const POS_CONFIG = {
  Arquero: { abbr: 'ARQ', bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: 'bg-amber-500' },
  Defensor: { abbr: 'DEF', bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300', dot: 'bg-sky-500' },
  Mediocampista: { abbr: 'MED', bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: 'bg-emerald-500' },
  Delantero: { abbr: 'DEL', bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: 'bg-rose-500' },
};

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
  return `${j.nombre} ${j.apellido}`.trim();
}

export default function App() {
  const [activeTab, setActiveTab] = useState('fecha');
  const [cargando, setCargando] = useState(true);
  const [errorFirebase, setErrorFirebase] = useState('');

  // Datos sincronizados desde Firestore
  const [jugadores, setJugadores] = useState([]);
  const [partido, setPartido] = useState({
    fecha: 'Jueves 21:00 hs',
    cancha: 'Cancha 1 (Fútbol 7)',
    titularesIds: [],
    suplentesIds: [],
    equipoAIds: [],
    equipoBIds: [],
  });
  const [historial, setHistorial] = useState([]);

  // Estados de interfaz
  const [jugadorSeleccionadoId, setJugadorSeleccionadoId] = useState('');
  const [editandoPartido, setEditandoPartido] = useState(false);
  const [tempFecha, setTempFecha] = useState('');
  const [tempCancha, setTempCancha] = useState('');

  // Registro / Edición de Jugador
  const [modalJugadorAbierto, setModalJugadorAbierto] = useState(false);
  const [jugadorEditandoId, setJugadorEditandoId] = useState(null);
  const [formNombre, setFormNombre] = useState('');
  const [formApellido, setFormApellido] = useState('');
  const [formFechaNac, setFormFechaNac] = useState('');
  const [formPosicion, setFormPosicion] = useState('Mediocampista');
  const [guardandoJugador, setGuardandoJugador] = useState(false);

  // Modo Admin
  const [isAdmin, setIsAdmin] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // Feedback UI
  const [copiado, setCopiado] = useState(false);
  const [notificacion, setNotificacion] = useState('');
  const [confirmarReset, setConfirmarReset] = useState(false);

  const mostrarNotif = (msg) => {
    setNotificacion(msg);
    setTimeout(() => setNotificacion(''), 3500);
  };

  // --- SUSCRIPCIÓN EN TIEMPO REAL A FIRESTORE ---
  useEffect(() => {
    // 1. Escuchar colección 'jugadores'
    const unsubJugadores = onSnapshot(
      collection(db, 'jugadores'),
      (snapshot) => {
        const lista = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setJugadores(lista);
        setCargando(false);
      },
      (err) => {
        console.error(err);
        setErrorFirebase('Error conectando con Firestore. Revisá src/firebase.js y las reglas.');
        setCargando(false);
      }
    );

    // 2. Escuchar documento fijo 'partido_actual/proximo'
    const partidoRef = doc(db, 'partido_actual', 'proximo');
    const unsubPartido = onSnapshot(partidoRef, async (docSnap) => {
      if (docSnap.exists()) {
        setPartido(docSnap.data());
      } else {
        // Si es la primera vez que se abre la app, crea el documento base
        const inicial = {
          fecha: 'Jueves 21:00 hs',
          cancha: 'Cancha 1 (Fútbol 7)',
          titularesIds: [],
          suplentesIds: [],
          equipoAIds: [],
          equipoBIds: [],
        };
        await setDoc(partidoRef, inicial);
      }
    });

    // 3. Escuchar colección 'historial_partidos'
    const qHistorial = query(collection(db, 'historial_partidos'), orderBy('timestamp', 'desc'));
    const unsubHistorial = onSnapshot(qHistorial, (snapshot) => {
      const hist = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setHistorial(hist);
    });

    return () => {
      unsubJugadores();
      unsubPartido();
      unsubHistorial();
    };
  }, []);

  // --- HELPERS ---
  const getJugador = (id) => jugadores.find((j) => j.id === id);

  const titulares = useMemo(
    () => (partido.titularesIds || []).map(getJugador).filter(Boolean),
    [partido.titularesIds, jugadores]
  );

  const suplentes = useMemo(
    () => (partido.suplentesIds || []).map(getJugador).filter(Boolean),
    [partido.suplentesIds, jugadores]
  );

  const equipoA = useMemo(
    () => (partido.equipoAIds || []).map(getJugador).filter(Boolean),
    [partido.equipoAIds, jugadores]
  );

  const equipoB = useMemo(
    () => (partido.equipoBIds || []).map(getJugador).filter(Boolean),
    [partido.equipoBIds, jugadores]
  );

  const jugadoresDisponiblesParaAnotarse = useMemo(() => {
    const anotados = new Set([...(partido.titularesIds || []), ...(partido.suplentesIds || [])]);
    return jugadores
      .filter((j) => !anotados.has(j.id))
      .sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b)));
  }, [jugadores, partido.titularesIds, partido.suplentesIds]);

  const tablaOrdenada = useMemo(() => {
    return [...jugadores].sort((a, b) => {
      if ((b.puntos || 0) !== (a.puntos || 0)) return (b.puntos || 0) - (a.puntos || 0);
      if ((b.pg || 0) !== (a.pg || 0)) return (b.pg || 0) - (a.pg || 0);
      const efA = a.pj > 0 ? a.puntos / (a.pj * 3) : 0;
      const efB = b.pj > 0 ? b.puntos / (b.pj * 3) : 0;
      return efB - efA;
    });
  }, [jugadores]);

  const rankingMap = useMemo(() => {
    const map = {};
    tablaOrdenada.forEach((j, idx) => {
      map[j.id] = idx + 1;
    });
    return map;
  }, [tablaOrdenada]);

  // --- REGISTRO Y EDICIÓN DE JUGADOR ---
  const abrirModalNuevoJugador = () => {
    setJugadorEditandoId(null);
    setFormNombre('');
    setFormApellido('');
    setFormFechaNac('1995-01-01');
    setFormPosicion('Mediocampista');
    setModalJugadorAbierto(true);
  };

  const abrirModalEditarJugador = (jugador) => {
    setJugadorEditandoId(jugador.id);
    setFormNombre(jugador.nombre);
    setFormApellido(jugador.apellido);
    setFormFechaNac(jugador.fechaNacimiento || '1995-01-01');
    setFormPosicion(jugador.posicion || 'Mediocampista');
    setModalJugadorAbierto(true);
  };

  const guardarJugador = async (e) => {
    e.preventDefault();
    const nom = formNombre.trim();
    const ape = formApellido.trim();
    if (!nom || !ape) return;

    const duplicado = jugadores.some(
      (j) =>
        j.id !== jugadorEditandoId &&
        j.nombre.toLowerCase() === nom.toLowerCase() &&
        j.apellido.toLowerCase() === ape.toLowerCase()
    );
    if (duplicado) {
      mostrarNotif('Ya existe un jugador con ese nombre y apellido');
      return;
    }

    setGuardandoJugador(true);
    try {
      if (jugadorEditandoId) {
        await updateDoc(doc(db, 'jugadores', jugadorEditandoId), {
          nombre: nom,
          apellido: ape,
          fechaNacimiento: formFechaNac,
          posicion: formPosicion,
        });
        mostrarNotif(`Ficha de ${nom} ${ape} actualizada`);
      } else {
        const docRef = await addDoc(collection(db, 'jugadores'), {
          nombre: nom,
          apellido: ape,
          fechaNacimiento: formFechaNac,
          posicion: formPosicion,
          pj: 0,
          pg: 0,
          pe: 0,
          pp: 0,
          puntos: 0,
        });
        setJugadorSeleccionadoId(docRef.id);
        mostrarNotif(`¡${nom} ${ape} registrado! Ya podés anotarte en la lista`);
      }
      setModalJugadorAbierto(false);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar el jugador en Firebase');
    } finally {
      setGuardandoJugador(false);
    }
  };

  // --- CONVOCATORIA ---
  const handleAnotarse = async (e) => {
    e.preventDefault();
    if (!jugadorSeleccionadoId) return;
    const jugador = getJugador(jugadorSeleccionadoId);
    if (!jugador) return;

    const titIds = partido.titularesIds || [];
    const supIds = partido.suplentesIds || [];
    if (titIds.includes(jugador.id) || supIds.includes(jugador.id)) return;

    const partidoRef = doc(db, 'partido_actual', 'proximo');
    try {
      if (titIds.length < 14) {
        await updateDoc(partidoRef, {
          titularesIds: [...titIds, jugador.id],
          equipoAIds: [],
          equipoBIds: [],
        });
        mostrarNotif(`¡${nombreCompleto(jugador)} entró a los titulares! (#${titIds.length + 1})`);
      } else {
        await updateDoc(partidoRef, {
          suplentesIds: [...supIds, jugador.id],
        });
        mostrarNotif(`${nombreCompleto(jugador)} pasó a suplentes (#${supIds.length + 1})`);
      }
      setJugadorSeleccionadoId('');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al anotarse');
    }
  };

  const handleBajarse = async (id) => {
    const jugador = getJugador(id);
    let nuevosTitulares = [...(partido.titularesIds || [])];
    let nuevosSuplentes = [...(partido.suplentesIds || [])];
    let mensaje = `${jugador ? nombreCompleto(jugador) : 'Jugador'} se bajó de la lista.`;

    if (nuevosTitulares.includes(id)) {
      nuevosTitulares = nuevosTitulares.filter((tid) => tid !== id);
      if (nuevosSuplentes.length > 0) {
        const primerSuplenteId = nuevosSuplentes.shift();
        const suplenteObj = getJugador(primerSuplenteId);
        nuevosTitulares.push(primerSuplenteId);
        mensaje += ` ¡Subió ${suplenteObj ? nombreCompleto(suplenteObj) : 'un suplente'} a titular!`;
      }
    } else {
      nuevosSuplentes = nuevosSuplentes.filter((sid) => sid !== id);
    }

    try {
      await updateDoc(doc(db, 'partido_actual', 'proximo'), {
        titularesIds: nuevosTitulares,
        suplentesIds: nuevosSuplentes,
        equipoAIds: (partido.equipoAIds || []).filter((eid) => eid !== id),
        equipoBIds: (partido.equipoBIds || []).filter((eid) => eid !== id),
      });
      mostrarNotif(mensaje);
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al actualizar la lista');
    }
  };

  const guardarInfoPartido = async () => {
    try {
      await updateDoc(doc(db, 'partido_actual', 'proximo'), {
        fecha: tempFecha || partido.fecha,
        cancha: tempCancha || partido.cancha,
      });
      setEditandoPartido(false);
      mostrarNotif('Datos del partido actualizados');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar datos del partido');
    }
  };

  const copiarListaWhatsApp = () => {
    let texto = `⚽ *FÚTBOL 7 - ${partido.fecha.toUpperCase()}*\n`;
    texto += `📍 ${partido.cancha}\n\n`;
    texto += `*TITULARES (${titulares.length}/14):*\n`;
    for (let i = 0; i < 14; i++) {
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
    mostrarNotif('Lista copiada para pegar en WhatsApp');
  };

  // --- ARMADOR INTELIGENTE DE EQUIPOS ---
  const armarEquiposBalanceados = async () => {
    if (titulares.length < 2) return;

    const grupos = {
      Arquero: [],
      Defensor: [],
      Mediocampista: [],
      Delantero: [],
    };

    titulares.forEach((j) => {
      const pos = grupos[j.posicion] ? j.posicion : 'Mediocampista';
      grupos[pos].push(j);
    });

    Object.keys(grupos).forEach((pos) => {
      grupos[pos].sort((a, b) => {
        if ((b.puntos || 0) !== (a.puntos || 0)) return (b.puntos || 0) - (a.puntos || 0);
        const efA = a.pj > 0 ? a.puntos / a.pj : 0;
        const efB = b.pj > 0 ? b.puntos / b.pj : 0;
        if (efB !== efA) return efB - efA;
        return Math.random() - 0.5;
      });
    });

    const eqA = [];
    const eqB = [];
    let ptsA = 0;
    let ptsB = 0;
    const maxPorEquipo = Math.ceil(titulares.length / 2);

    const ordenPosiciones = ['Arquero', 'Defensor', 'Mediocampista', 'Delantero'];

    ordenPosiciones.forEach((pos) => {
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
      await updateDoc(doc(db, 'partido_actual', 'proximo'), {
        equipoAIds: eqA.map((j) => j.id),
        equipoBIds: eqB.map((j) => j.id),
      });
      mostrarNotif('Equipos balanceados por posición y puntos de tabla');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al guardar los equipos');
    }
  };

  const armarEquiposAzar = async () => {
    if (titulares.length < 2) return;
    const mezclados = [...titulares].sort(() => Math.random() - 0.5);
    const mitad = Math.ceil(mezclados.length / 2);
    try {
      await updateDoc(doc(db, 'partido_actual', 'proximo'), {
        equipoAIds: mezclados.slice(0, mitad).map((j) => j.id),
        equipoBIds: mezclados.slice(mitad).map((j) => j.id),
      });
      mostrarNotif('Equipos mezclados al azar');
    } catch (err) {
      console.error(err);
    }
  };

  const moverJugadorDeEquipo = async (id, destino) => {
    let a = (partido.equipoAIds || []).filter((x) => x !== id);
    let b = (partido.equipoBIds || []).filter((x) => x !== id);
    if (destino === 'A') a.push(id);
    if (destino === 'B') b.push(id);
    try {
      await updateDoc(doc(db, 'partido_actual', 'proximo'), {
        equipoAIds: a,
        equipoBIds: b,
      });
    } catch (err) {
      console.error(err);
    }
  };

  // --- CERRAR FECHA Y SUMAR PUNTOS ---
  const cerrarPartido = async (resultado) => {
    if (equipoA.length === 0 || equipoB.length === 0) return;

    const batch = writeBatch(db);
    const idsA = new Set(equipoA.map((j) => j.id));
    const idsB = new Set(equipoB.map((j) => j.id));

    // 1. Actualizar estadísticas de cada jugador que participó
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

    // 2. Guardar registro en historial_partidos
    const nuevoHistRef = doc(collection(db, 'historial_partidos'));
    batch.set(nuevoHistRef, {
      fecha: partido.fecha,
      cancha: partido.cancha,
      resultado,
      equipoA: equipoA.map((j) => ({ nombre: nombreCompleto(j), posicion: j.posicion })),
      equipoB: equipoB.map((j) => ({ nombre: nombreCompleto(j), posicion: j.posicion })),
      timestamp: Date.now(),
    });

    // 3. Limpiar convocatoria para la próxima semana
    batch.update(doc(db, 'partido_actual', 'proximo'), {
      titularesIds: [],
      suplentesIds: [],
      equipoAIds: [],
      equipoBIds: [],
    });

    try {
      await batch.commit();
      mostrarNotif('¡Partido cerrado en Firebase! Puntos sumados a la tabla anual');
      setActiveTab('tabla');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al cerrar el partido en Firebase');
    }
  };

  const reiniciarTemporada = async () => {
    const batch = writeBatch(db);
    jugadores.forEach((j) => {
      batch.update(doc(db, 'jugadores', j.id), {
        pj: 0,
        pg: 0,
        pe: 0,
        pp: 0,
        puntos: 0,
      });
    });

    try {
      await batch.commit();
      setConfirmarReset(false);
      mostrarNotif('Temporada reiniciada. Todos arrancan con 0 puntos');
    } catch (err) {
      console.error(err);
      mostrarNotif('Error al reiniciar la temporada');
    }
  };

  // --- ADMIN AUTH ---
  const handleAdminToggle = () => {
    if (isAdmin) {
      setIsAdmin(false);
      mostrarNotif('Modo Admin desactivado');
    } else {
      setShowPinModal(true);
      setPinInput('');
      setPinError(false);
    }
  };

  const verificarPin = (e) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      setIsAdmin(true);
      setShowPinModal(false);
      mostrarNotif('Modo Admin activado');
    } else {
      setPinError(true);
    }
  };

  // Métricas comparativas de equipos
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

  const BadgePosicion = ({ posicion }) => {
    const cfg = POS_CONFIG[posicion] || POS_CONFIG.Mediocampista;
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border ${cfg.bg} ${cfg.text} ${cfg.border}`}>
        {cfg.abbr}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-20 font-sans">
      {/* HEADER */}
      <header className="bg-emerald-700 text-white shadow-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-white/20 p-2 rounded-xl">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-tight flex items-center gap-1.5">
                Fútbol 7 Semanal
                <span className="inline-flex items-center gap-1 bg-emerald-800/80 text-emerald-200 text-[10px] px-1.5 py-0.5 rounded font-medium">
                  <Database className="w-2.5 h-2.5" /> En vivo
                </span>
              </h1>
              <p className="text-emerald-100 text-xs">Convocatoria, Equipos y Tabla Anual</p>
            </div>
          </div>

          <button
            onClick={handleAdminToggle}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              isAdmin
                ? 'bg-amber-400 text-slate-900 shadow-sm'
                : 'bg-emerald-800 text-emerald-100 hover:bg-emerald-900'
            }`}
          >
            {isAdmin ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {isAdmin ? 'Admin Activo' : 'Admin'}
          </button>
        </div>

        {/* TABS */}
        <div className="max-w-3xl mx-auto px-2 grid grid-cols-4 border-t border-emerald-600/60">
          <button
            onClick={() => setActiveTab('fecha')}
            className={`py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'fecha'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Fecha ({titulares.length}/14)</span>
          </button>

          <button
            onClick={() => setActiveTab('equipos')}
            className={`py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'equipos'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Equipos</span>
          </button>

          <button
            onClick={() => setActiveTab('tabla')}
            className={`py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'tabla'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Tabla</span>
          </button>

          <button
            onClick={() => setActiveTab('plantel')}
            className={`py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'plantel'
                ? 'border-amber-300 text-white bg-emerald-800/40'
                : 'border-transparent text-emerald-100 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Plantel ({jugadores.length})</span>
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
        {errorFirebase && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm">
            {errorFirebase}
          </div>
        )}

        {cargando ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-500 shadow-sm border border-slate-200">
            Conectando con Firebase Firestore...
          </div>
        ) : (
          <>
            {/* ================= TAB 1: FECHA ACTUAL ================= */}
            {activeTab === 'fecha' && (
              <>
                <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
                  {!editandoPartido ? (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          Próximo Partido
                        </span>
                        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2 pt-1">
                          <Clock className="w-5 h-5 text-emerald-600" />
                          {partido.fecha}
                        </h2>
                        <p className="text-slate-600 text-sm flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-slate-400" />
                          {partido.cancha}
                        </p>
                      </div>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setTempFecha(partido.fecha);
                            setTempCancha(partido.cancha);
                            setEditandoPartido(true);
                          }}
                          className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 rounded-lg transition"
                          title="Editar fecha y cancha"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm text-slate-700">Editar detalles del partido</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={tempFecha}
                          onChange={(e) => setTempFecha(e.target.value)}
                          placeholder="Ej: Jueves 21:00 hs"
                          className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          value={tempCancha}
                          onChange={(e) => setTempCancha(e.target.value)}
                          placeholder="Ej: Cancha 1"
                          className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setEditandoPartido(false)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={guardarInfoPartido}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 flex items-center gap-1"
                        >
                          <Save className="w-3.5 h-3.5" /> Guardar
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Barra de cupo */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex justify-between text-xs font-medium mb-1.5">
                      <span className="text-slate-600">
                        Cupo titulares: <strong className="text-slate-900">{titulares.length} de 14</strong>
                      </span>
                      <span className={titulares.length === 14 ? 'text-emerald-600 font-semibold' : 'text-amber-600'}>
                        {titulares.length === 14 ? '¡Lista completa!' : `Faltan ${14 - titulares.length}`}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          titulares.length === 14 ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                        style={{ width: `${Math.min(100, (titulares.length / 14) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* ANOTARSE O REGISTRARSE */}
                <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-emerald-600" />
                      Anotarse al partido
                    </h3>
                    <button
                      onClick={abrirModalNuevoJugador}
                      className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition"
                    >
                      + Soy nuevo (Registrarme)
                    </button>
                  </div>

                  <form onSubmit={handleAnotarse} className="flex gap-2">
                    <select
                      value={jugadorSeleccionadoId}
                      onChange={(e) => setJugadorSeleccionadoId(e.target.value)}
                      className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                    >
                      <option value="">Elegí tu nombre de la lista...</option>
                      {jugadoresDisponiblesParaAnotarse.map((j) => (
                        <option key={j.id} value={j.id}>
                          {nombreCompleto(j)} — {j.posicion} ({j.puntos || 0} pts)
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!jugadorSeleccionadoId}
                      className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition shrink-0"
                    >
                      {titulares.length < 14 ? 'Anotarme' : 'Ir a Suplentes'}
                    </button>
                  </form>
                </div>

                {/* LISTA DE TITULARES */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="font-bold text-slate-800 text-sm">Titulares ({titulares.length}/14)</h3>
                    <button
                      onClick={copiarListaWhatsApp}
                      className="flex items-center gap-1.5 text-xs font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 px-3 py-1.5 rounded-lg transition"
                    >
                      {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiado ? '¡Copiada!' : 'Copiar para WhatsApp'}
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {Array.from({ length: 14 }).map((_, idx) => {
                      const jugador = titulares[idx];
                      return (
                        <div key={idx} className="px-4 py-2.5 flex items-center justify-between hover:bg-slate-50/60">
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                                jugador ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            {jugador ? (
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-slate-800 text-sm">{nombreCompleto(jugador)}</span>
                                <BadgePosicion posicion={jugador.posicion} />
                                <span className="text-[11px] text-slate-400">
                                  #{rankingMap[jugador.id]} ({jugador.puntos || 0} pts)
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-sm italic">Lugar disponible</span>
                            )}
                          </div>

                          {jugador && (
                            <button
                              onClick={() => handleBajarse(jugador.id)}
                              className="text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1 transition shrink-0"
                            >
                              <UserMinus className="w-3.5 h-3.5" /> Bajarse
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
                      {suplentes.map((jugador, idx) => (
                        <div key={jugador.id} className="px-4 py-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold flex items-center justify-center">
                              S{idx + 1}
                            </span>
                            <span className="font-medium text-slate-800 text-sm">{nombreCompleto(jugador)}</span>
                            <BadgePosicion posicion={jugador.posicion} />
                          </div>
                          <button
                            onClick={() => handleBajarse(jugador.id)}
                            className="text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Bajarse
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ================= TAB 2: ARMADOR DE EQUIPOS ================= */}
            {activeTab === 'equipos' && (
              <>
                {isAdmin ? (
                  <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-slate-800 text-base">Armador Inteligente de Equipos</h2>
                      <span className="text-xs text-slate-500">{titulares.length} convocados</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Equilibra <strong>posiciones</strong> (separa arqueros, defensores, medios y delanteros) y{' '}
                      <strong>puntaje de tabla</strong> para que los líderes no queden juntos.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        onClick={armarEquiposBalanceados}
                        disabled={titulares.length < 2}
                        className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition shadow-sm"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        Armado Parejo (Posición + Puntos)
                      </button>
                      <button
                        onClick={armarEquiposAzar}
                        disabled={titulares.length < 2}
                        className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition"
                      >
                        <Shuffle className="w-4 h-4" />
                        Mezclar al Azar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between">
                    <p className="text-xs text-amber-900">
                      Activá el <strong>Modo Admin</strong> arriba para armar los equipos o cerrar el resultado.
                    </p>
                    <button
                      onClick={handleAdminToggle}
                      className="text-xs font-bold bg-amber-400 text-slate-900 px-3 py-1.5 rounded-lg shrink-0"
                    >
                      Entrar Admin
                    </button>
                  </div>
                )}

                {titulares.filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id)).length >
                  0 && (
                  <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                      Sin asignar ({titulares.filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id)).length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {titulares
                        .filter((t) => !partido.equipoAIds?.includes(t.id) && !partido.equipoBIds?.includes(t.id))
                        .map((j) => (
                          <div
                            key={j.id}
                            className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <BadgePosicion posicion={j.posicion} />
                            <span className="font-medium">{nombreCompleto(j)}</span>
                            <span className="text-slate-400">({j.puntos || 0}p)</span>
                            {isAdmin && (
                              <div className="flex gap-1 ml-1">
                                <button
                                  onClick={() => moverJugadorDeEquipo(j.id, 'A')}
                                  className="px-1.5 py-0.5 bg-blue-600 text-white rounded font-bold hover:bg-blue-700"
                                >
                                  A
                                </button>
                                <button
                                  onClick={() => moverJugadorDeEquipo(j.id, 'B')}
                                  className="px-1.5 py-0.5 bg-rose-600 text-white rounded font-bold hover:bg-rose-700"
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

                {/* COMPARATIVA EQUIPOS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* EQUIPO A */}
                  <div className="bg-white rounded-2xl shadow-sm border-2 border-blue-200 overflow-hidden">
                    <div className="bg-blue-600 text-white px-4 py-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base">Equipo A (Claro)</h3>
                        <span className="text-xs bg-blue-700 px-2.5 py-1 rounded-full font-semibold">
                          {equipoA.length} jug · {statsEquipoA.pts} pts
                        </span>
                      </div>
                      {equipoA.length > 0 && (
                        <div className="flex gap-3 text-[11px] text-blue-100 mt-1">
                          <span>ARQ: {statsEquipoA.arqs}</span>
                          {statsEquipoA.promEdad > 0 && <span>Edad prom: {statsEquipoA.promEdad} años</span>}
                        </div>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 min-h-[220px]">
                      {equipoA.length === 0 ? (
                        <p className="text-slate-400 text-xs text-center py-12">Sin jugadores asignados</p>
                      ) : (
                        equipoA.map((j, idx) => (
                          <div key={j.id} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-blue-600 w-4">{idx + 1}.</span>
                              <span className="font-medium text-slate-800">{nombreCompleto(j)}</span>
                              <BadgePosicion posicion={j.posicion} />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500 font-medium">{j.puntos || 0} pts</span>
                              {isAdmin && (
                                <button
                                  onClick={() => moverJugadorDeEquipo(j.id, 'B')}
                                  className="text-xs bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 px-2 py-0.5 rounded font-medium"
                                >
                                  → B
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* EQUIPO B */}
                  <div className="bg-white rounded-2xl shadow-sm border-2 border-rose-200 overflow-hidden">
                    <div className="bg-rose-600 text-white px-4 py-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base">Equipo B (Oscuro)</h3>
                        <span className="text-xs bg-rose-700 px-2.5 py-1 rounded-full font-semibold">
                          {equipoB.length} jug · {statsEquipoB.pts} pts
                        </span>
                      </div>
                      {equipoB.length > 0 && (
                        <div className="flex gap-3 text-[11px] text-rose-100 mt-1">
                          <span>ARQ: {statsEquipoB.arqs}</span>
                          {statsEquipoB.promEdad > 0 && <span>Edad prom: {statsEquipoB.promEdad} años</span>}
                        </div>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100 min-h-[220px]">
                      {equipoB.length === 0 ? (
                        <p className="text-slate-400 text-xs text-center py-12">Sin jugadores asignados</p>
                      ) : (
                        equipoB.map((j, idx) => (
                          <div key={j.id} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-rose-600 w-4">{idx + 1}.</span>
                              <span className="font-medium text-slate-800">{nombreCompleto(j)}</span>
                              <BadgePosicion posicion={j.posicion} />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500 font-medium">{j.puntos || 0} pts</span>
                              {isAdmin && (
                                <button
                                  onClick={() => moverJugadorDeEquipo(j.id, 'A')}
                                  className="text-xs bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 px-2 py-0.5 rounded font-medium"
                                >
                                  ← A
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* CERRAR PARTIDO */}
                {isAdmin && equipoA.length > 0 && equipoB.length > 0 && (
                  <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-3">
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-amber-400" />
                      <h3 className="font-bold text-base">Finalizar Partido y Sumar Puntos</h3>
                    </div>
                    <p className="text-slate-300 text-xs">
                      Seleccioná el resultado. Se sumarán +3 pts al ganador, +1 pt por empate y +1 PJ a los{' '}
                      {equipoA.length + equipoB.length} jugadores.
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

            {/* ================= TAB 3: TABLA ANUAL ================= */}
            {activeTab === 'tabla' && (
              <>
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-slate-800 text-base">Tabla Anual de Posiciones</h2>
                      <p className="text-xs text-slate-500">Victoria: 3 pts · Empate: 1 pt · Derrota: 0 pts</p>
                    </div>
                    {isAdmin && (
                      <button
                        onClick={() => setConfirmarReset(true)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Cerrar Año
                      </button>
                    )}
                  </div>

                  {confirmarReset && (
                    <div className="bg-rose-50 border-b border-rose-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <p className="text-xs text-rose-900 font-medium">
                        ¿Seguro que querés reiniciar todos los puntajes a 0 para arrancar una nueva temporada?
                      </p>
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => setConfirmarReset(false)}
                          className="px-3 py-1.5 bg-white text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={reiniciarTemporada}
                          className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold"
                        >
                          Sí, reiniciar
                        </button>
                      </div>
                    </div>
                  )}

                  {tablaOrdenada.length === 0 ? (
                    <p className="text-center text-slate-400 text-sm py-10">
                      Todavía no hay jugadores registrados. Sumalos desde la pestaña Plantel.
                    </p>
                  ) : (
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
                          {tablaOrdenada.map((j, index) => {
                            const efectividad = j.pj > 0 ? Math.round((j.puntos / (j.pj * 3)) * 100) : 0;
                            let medalla = null;
                            if (index === 0 && j.puntos > 0) medalla = '🥇';
                            if (index === 1 && j.puntos > 0) medalla = '🥈';
                            if (index === 2 && j.puntos > 0) medalla = '🥉';

                            return (
                              <tr key={j.id} className={index === 0 && j.puntos > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                                <td className="py-3 pl-4 pr-2 font-bold text-slate-500">{medalla || index + 1}</td>
                                <td className="py-3 px-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-800">{nombreCompleto(j)}</span>
                                    <BadgePosicion posicion={j.posicion} />
                                  </div>
                                </td>
                                <td className="py-3 px-2 text-center font-extrabold text-emerald-700 text-base">
                                  {j.puntos || 0}
                                </td>
                                <td className="py-3 px-2 text-center text-slate-600">{j.pj || 0}</td>
                                <td className="py-3 px-2 text-center font-medium text-emerald-600">{j.pg || 0}</td>
                                <td className="py-3 px-2 text-center text-slate-500">{j.pe || 0}</td>
                                <td className="py-3 px-2 text-center text-rose-500">{j.pp || 0}</td>
                                <td className="py-3 pl-2 pr-4 text-right text-xs font-medium text-slate-500">
                                  {efectividad}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* HISTORIAL DE FECHAS */}
                <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                  <h3 className="font-bold text-slate-800 text-sm">Historial de Partidos Jugados</h3>
                  {historial.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Todavía no hay fechas cerradas. Cuando cierres un partido desde la pestaña Equipos aparecerá acá.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {historial.map((h) => (
                        <div key={h.id} className="border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700">{h.fecha}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                h.resultado === 'A'
                                  ? 'bg-blue-100 text-blue-800'
                                  : h.resultado === 'B'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {h.resultado === 'A'
                                ? 'Ganó Equipo A'
                                : h.resultado === 'B'
                                ? 'Ganó Equipo B'
                                : 'Empate'}
                            </span>
                          </div>
                          <p className="text-slate-500">
                            <strong className="text-blue-700">A:</strong>{' '}
                            {(h.equipoA || []).map((x) => (typeof x === 'string' ? x : x.nombre)).join(', ')}
                          </p>
                          <p className="text-slate-500">
                            <strong className="text-rose-700">B:</strong>{' '}
                            {(h.equipoB || []).map((x) => (typeof x === 'string' ? x : x.nombre)).join(', ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ================= TAB 4: PLANTEL Y REGISTRO ================= */}
            {activeTab === 'plantel' && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-slate-800 text-base">Fichas del Plantel ({jugadores.length})</h2>
                    <p className="text-xs text-slate-500">Datos personales y posición preferida para armar equipos</p>
                  </div>
                  <button
                    onClick={abrirModalNuevoJugador}
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3 py-2 rounded-xl transition shadow-sm"
                  >
                    <UserPlus className="w-4 h-4" /> Nuevo Jugador
                  </button>
                </div>

                {jugadores.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-sm text-slate-500">No hay jugadores cargados todavía.</p>
                    <button
                      onClick={abrirModalNuevoJugador}
                      className="text-xs font-bold text-emerald-700 underline"
                    >
                      Registrar el primer jugador
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {[...jugadores]
                      .sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b)))
                      .map((j) => {
                        const edad = calcularEdad(j.fechaNacimiento);
                        return (
                          <div key={j.id} className="px-4 py-3 flex items-center justify-between hover:bg-slate-50">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800 text-sm">{nombreCompleto(j)}</span>
                                <BadgePosicion posicion={j.posicion} />
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-2">
                                <span>{j.posicion}</span>
                                {edad !== null && (
                                  <>
                                    <span>·</span>
                                    <span>{edad} años</span>
                                  </>
                                )}
                                <span>·</span>
                                <span className="font-medium text-emerald-700">{j.puntos || 0} pts</span>
                              </div>
                            </div>

                            <button
                              onClick={() => abrirModalEditarJugador(j)}
                              className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                              title="Editar ficha"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL REGISTRO / EDICIÓN DE JUGADOR */}
      {modalJugadorAbierto && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                {jugadorEditandoId ? 'Editar Ficha de Jugador' : 'Registro de Jugador'}
              </h3>
              <button
                onClick={() => setModalJugadorAbierto(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={guardarJugador} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={formNombre}
                    onChange={(e) => setFormNombre(e.target.value)}
                    placeholder="Ej: Julián"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
                  <input
                    type="text"
                    required
                    value={formApellido}
                    onChange={(e) => setFormApellido(e.target.value)}
                    placeholder="Ej: Álvarez"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha de Nacimiento *</label>
                <input
                  type="date"
                  required
                  value={formFechaNac}
                  onChange={(e) => setFormFechaNac(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                />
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
                            ? `${cfg.bg} ${cfg.text} ${cfg.border} ring-2 ring-offset-1 ring-emerald-500/40`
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
                  onClick={() => setModalJugadorAbierto(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoJugador}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-sm font-semibold"
                >
                  {guardandoJugador ? 'Guardando...' : jugadorEditandoId ? 'Guardar Cambios' : 'Registrarme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PIN ADMIN */}
      {showPinModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xs w-full p-5 shadow-xl space-y-4">
            <div className="text-center space-y-1">
              <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900">Acceso Administrador</h3>
              <p className="text-xs text-slate-500">Ingresá el PIN del organizador</p>
            </div>

            <form onSubmit={verificarPin} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN"
                autoFocus
                className="w-full text-center tracking-widest text-lg font-bold border border-slate-300 rounded-xl py-2.5 focus:outline-none focus:border-emerald-500"
              />
              {pinError && <p className="text-xs text-rose-600 text-center font-medium">PIN incorrecto</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 text-slate-600 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                >
                  Entrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}