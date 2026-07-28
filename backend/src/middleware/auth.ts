// src/middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'default_secret';

// =============================================
// 1. EXTEND TYPE REQUEST (agar req.user dikenali TypeScript)
// =============================================
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        email: string;
        role: string;
        fullName: string;
      };
    }
  }
}

// =============================================
// 2. MIDDLEWARE UTAMA: AUTHENTICATE
//    Memeriksa token JWT dan mengambil data user
// =============================================
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // Ambil header Authorization
    const authHeader = req.headers.authorization;

    // Cek apakah header ada dan formatnya benar (Bearer <token>)
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Token tidak ditemukan atau format salah',
      });
    }

    // Ekstrak token (hilangkan kata "Bearer ")
    const token = authHeader.split(' ')[1];

    // Verifikasi token JWT
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: number;
      email: string;
      role: string;
    };

    // Ambil data user dari database (untuk memastikan user masih aktif)
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        role: true,
        fullName: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: User tidak ditemukan',
      });
    }

    // Simpan data user ke req.user agar bisa dipakai di route selanjutnya
    req.user = user;

    // Lanjut ke handler berikutnya (route controller)
    next();
  } catch (error) {
    // Tangani error JWT
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Token tidak valid',
      });
    }
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Token sudah kadaluarsa, silakan login ulang',
      });
    }

    // Error lainnya
    console.error('Auth middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Terjadi error pada server saat autentikasi',
    });
  }
};

// =============================================
// 3. MIDDLEWARE AUTHORIZATION: requireRole
//    Memastikan user memiliki role yang diizinkan
// =============================================
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Pastikan authenticate sudah dijalankan sebelumnya (req.user harus ada)
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Silakan login terlebih dahulu',
      });
    }

    // Cek apakah role user termasuk dalam allowedRoles
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Akses ditolak. Role Anda (${req.user.role}) tidak memiliki izin.`,
      });
    }

    // Lanjut ke handler
    next();
  };
};