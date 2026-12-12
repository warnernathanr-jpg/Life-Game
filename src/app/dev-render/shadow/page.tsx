"use client";
import { Canvas } from "@react-three/fiber";
export default function P() {
  return (
    <div style={{ position: "fixed", inset: 0 }}>
      <Canvas shadows camera={{ position: [6, 6, 6] }}>
        <ambientLight intensity={0.3} />
        <directionalLight position={[-5, 8, 2]} intensity={2} castShadow />
        <mesh castShadow position={[0, 1, 0]}><boxGeometry args={[1, 2, 1]} /><meshStandardMaterial color="orange" /></mesh>
        <mesh receiveShadow rotation-x={-Math.PI / 2}><planeGeometry args={[10, 10]} /><meshStandardMaterial color="#9c6" /></mesh>
      </Canvas>
    </div>
  );
}
