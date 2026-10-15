import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { hoyLima } from '../lib/fechas';

const CLAVE = 'noraweb.carrito';
const CarritoContext = createContext(null);

function leer() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE));
    // Un carrito de un día que ya pasó vuelve a hoy
    if (guardado && guardado.fecha >= hoyLima()) return guardado;
  } catch {
    /* almacenamiento no disponible o dato corrupto */
  }
  return { fecha: hoyLima(), items: [] };
}

// Cada línea se distingue por producto, corte y nota (dos porciones con distinto corte son líneas distintas)
export const claveItem = ({ productoId, corte, nota }) => `${productoId}|${corte ?? ''}|${nota ?? ''}`;

export function CarritoProvider({ children }) {
  const [carrito, setCarrito] = useState(leer);

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(carrito));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [carrito]);

  const agregar = useCallback((producto, { cantidad, corte = null, nota = '' }) => {
    setCarrito((c) => {
      const nuevo = {
        productoId: producto.id,
        nombre: producto.nombre,
        precio: producto.precio,
        imagenUrl: producto.imagenUrl,
        admiteCorte: producto.admiteCorte,
        corte,
        nota: nota.trim() || null,
        cantidad,
      };
      const clave = claveItem(nuevo);
      const existe = c.items.find((i) => claveItem(i) === clave);
      const items = existe
        ? c.items.map((i) => (claveItem(i) === clave ? { ...i, cantidad: i.cantidad + cantidad } : i))
        : [...c.items, nuevo];
      return { ...c, items };
    });
  }, []);

  const cambiarCantidad = useCallback((clave, cantidad) => {
    setCarrito((c) => ({
      ...c,
      items: cantidad <= 0 ? c.items.filter((i) => claveItem(i) !== clave) : c.items.map((i) => (claveItem(i) === clave ? { ...i, cantidad } : i)),
    }));
  }, []);

  const quitar = useCallback((clave) => setCarrito((c) => ({ ...c, items: c.items.filter((i) => claveItem(i) !== clave) })), []);
  const vaciar = useCallback(() => setCarrito({ fecha: hoyLima(), items: [] }), []);
  const elegirFecha = useCallback((fecha) => setCarrito((c) => ({ ...c, fecha })), []);

  const valor = useMemo(() => {
    const total = carrito.items.reduce((t, i) => t + i.precio * i.cantidad, 0);
    const unidades = carrito.items.reduce((t, i) => t + i.cantidad, 0);
    const enCarrito = (productoId) => carrito.items.filter((i) => i.productoId === productoId).reduce((t, i) => t + i.cantidad, 0);
    return { ...carrito, total, unidades, enCarrito, agregar, cambiarCantidad, quitar, vaciar, elegirFecha };
  }, [carrito, agregar, cambiarCantidad, quitar, vaciar, elegirFecha]);

  return <CarritoContext.Provider value={valor}>{children}</CarritoContext.Provider>;
}

export const useCarrito = () => useContext(CarritoContext);

export const CORTES = [
  { valor: 'BORDE', texto: 'Borde' },
  { valor: 'CENTRO', texto: 'Centro' },
  { valor: 'ESQUINA', texto: 'Esquina' },
  { valor: 'MAS_DORADO', texto: 'Más dorado' },
];
export const textoCorte = (corte) => CORTES.find((c) => c.valor === corte)?.texto;
