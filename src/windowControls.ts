import { getCurrentWindow } from "@tauri-apps/api/window";

const getWindow = () => getCurrentWindow();

export const startDragging = async () => {
  await getWindow().startDragging();
};

export const minimizeWindow = async () => {
  await getWindow().minimize();
};

export const toggleMaximizeWindow = async () => {
  await getWindow().toggleMaximize();
};

export const closeWindow = async () => {
  await getWindow().close();
};
