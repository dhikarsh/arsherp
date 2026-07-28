// src/stock.ts
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// =============================================
// 1. TAMBAH STOK (IN)
// =============================================
export const addStock = async (req: Request, res: Response) => {
  try {
    const { productId, quantity, note } = req.body;
    const userId = req.user?.id; // dari middleware authenticate

    console.log('📦 Add Stock - Request body:', req.body);

    // Validasi input
    const productIdInt = parseInt(productId);
    const quantityInt = parseInt(quantity);
    if (!productIdInt || !quantityInt || quantityInt <= 0) {
      return res.status(400).json({
        success: false,
        message: 'productId dan quantity (positif) wajib diisi',
      });
    }

    // Cek apakah produk ada
    const product = await prisma.product.findUnique({
      where: { id: productIdInt },
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    console.log('✅ Product found:', product.name, 'Current stock:', product.stock);

    // Update stok produk (tambah)
    const updatedProduct = await prisma.product.update({
      where: { id: productIdInt },
      data: {
        stock: { increment: quantityInt },
      },
    });

    // Catat pergerakan stok dengan user
    const movement = await prisma.stockMovement.create({
      data: {
        quantity: quantityInt,
        type: 'IN',
        note: note || `Penambahan stok sebanyak ${quantityInt}`,
        product: {
          connect: { id: productIdInt },
        },
        user: {
          connect: { id: userId }, // <-- Sertakan user yang melakukan
        },
      },
    });

    res.status(201).json({
      success: true,
      message: 'Stok berhasil ditambahkan',
      data: {
        product: updatedProduct,
        movement,
      },
    });
  } catch (error) {
    console.error('❌ Add stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menambah stok',
      error: error.message,
    });
  }
};

// =============================================
// 2. KURANGI STOK (OUT)
// =============================================
export const removeStock = async (req: Request, res: Response) => {
  try {
    const { productId, quantity, note } = req.body;
    const userId = req.user?.id;

    const productIdInt = parseInt(productId);
    const quantityInt = parseInt(quantity);
    if (!productIdInt || !quantityInt || quantityInt <= 0) {
      return res.status(400).json({
        success: false,
        message: 'productId dan quantity (positif) wajib diisi',
      });
    }

    // Cek produk
    const product = await prisma.product.findUnique({
      where: { id: productIdInt },
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    // Cek stok mencukupi
    if (product.stock < quantityInt) {
      return res.status(400).json({
        success: false,
        message: `Stok tidak mencukupi. Stok saat ini: ${product.stock}`,
      });
    }

    // Update stok (kurangi)
    const updatedProduct = await prisma.product.update({
      where: { id: productIdInt },
      data: {
        stock: { decrement: quantityInt },
      },
    });

    // Catat pergerakan stok
    const movement = await prisma.stockMovement.create({
      data: {
        quantity: quantityInt,
        type: 'OUT',
        note: note || `Pengurangan stok sebanyak ${quantityInt}`,
        product: {
          connect: { id: productIdInt },
        },
        user: {
          connect: { id: userId },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: 'Stok berhasil dikurangi',
      data: {
        product: updatedProduct,
        movement,
      },
    });
  } catch (error) {
    console.error('❌ Remove stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengurangi stok',
      error: error.message,
    });
  }
};

// =============================================
// 3. LIHAT HISTORI STOK (Admin & Sales)
// =============================================
export const getStockHistory = async (req: Request, res: Response) => {
  try {
    const { productId } = req.query;

    const filter: any = {};
    if (productId) {
      const parsedId = parseInt(productId as string);
      if (!isNaN(parsedId)) {
        filter.productId = parsedId;
      }
    }

    const movements = await prisma.stockMovement.findMany({
      where: filter,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            category: true,
            unit: true,
          },
        },
        user: { // <-- Sertakan user yang melakukan
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({
      success: true,
      data: movements,
    });
  } catch (error) {
    console.error('❌ Get stock history error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil histori stok',
    });
  }
};

// =============================================
// 4. LIHAT PRODUK STOK RENDAH (Admin & Sales)
// =============================================
export const getLowStockProducts = async (req: Request, res: Response) => {
  try {
    const threshold = parseInt(req.query.threshold as string) || 10;

    const products = await prisma.product.findMany({
      where: {
        stock: {
          lte: threshold,
        },
      },
      orderBy: { stock: 'asc' },
    });

    res.json({
      success: true,
      data: products,
    });
  } catch (error) {
    console.error('❌ Get low stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil produk stok rendah',
    });
  }
};

// =============================================
// 5. CEK STOK PRODUK TERTENTU (Admin & Sales)
// =============================================
export const getProductStock = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'ID produk tidak valid',
      });
    }

    const product = await prisma.product.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        stock: true,
        unit: true,
        category: true,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Produk tidak ditemukan',
      });
    }

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    console.error('❌ Get product stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil stok produk',
    });
  }
};