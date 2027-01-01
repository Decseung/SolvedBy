import { api } from "./client-api";

export interface PhotoInfo {
  id: string;
  width: number;
  height: number;
}

/** 누가 보느냐에 따라 부르는 곳이 다르다. 비공개 카드의 사진은 주인과 운영자만 볼 수 있다. */
export type PhotoViewer = "public" | "owner" | "admin";
const PATHS = {
  public: "/api/photos",
  owner: "/api/me/card/photos",
  admin: "/api/admin/photos",
};

export const photoUrl = (
  id: string,
  size: "small" | "large",
  viewer: PhotoViewer = "public",
) => `${PATHS[viewer]}/${id}/${size}`;

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
// 서버가 줄이는 크기보다 조금 크게 보내서 두 번 줄여도 흐려지지 않게 한다.
const MAX_SIDE = 2400;

export async function uploadPhoto(file: File) {
  const body = new FormData();
  body.append("file", await shrink(file), "photo");
  return api<PhotoInfo>("/me/card/photos", { method: "POST", body });
}

/** 휴대폰 사진은 커서 올리는 데 오래 걸린다. 브라우저에서 먼저 줄이고, 못 하면 그대로 보낸다. */
async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    const scale = MAX_SIDE / Math.max(image.width, image.height);
    if (scale >= 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPG에는 투명한 곳이 없어서 검게 변하지 않도록 흰색을 깐다.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}
