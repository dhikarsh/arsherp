// src/orders.ts
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// =============================================
// 1. BUAT PESANAN BARU (Consumer atau Sales)
// =============================================
export const createOrder = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { items, totalAmount } = req.body;

    // Validasi
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Minimal 1 item harus disertakan',
      });
    }

    // Hitung total otomatis jika tidak dikirim
    let calculatedTotal = 0;
    for (const item of items) {
      const product = await prisma.product.findUnique({
        where: { id: parseInt(item.productId) },
      });
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Produk dengan ID ${item.productId} tidak ditemukan`,
        });
      }
      // Cek stok
      if (product.stock < parseInt(item.quantity)) {
        return res.status(400).json({
          success: false,
          message: `Stok ${product.name} tidak mencukupi. Tersedia: ${product.stock}`,
        });
      }
      const price = item.pricePerUnit || product.price || 0;
      calculatedTotal += price * parseInt(item.quantity);
    }

    const finalTotal = totalAmount || calculatedTotal;

    // Buat order dan kurangi stok
    const order = await prisma.$transaction(async (tx) => {
      // 1. Buat order
      const newOrder = await tx.order.create({
        data: {
          userId: userId,
          totalAmount: finalTotal,
          status: 'draft',
          items: {
            create: items.map((item: any) => ({
              productId: parseInt(item.productId),
              quantity: parseInt(item.quantity),
              pricePerUnit: item.pricePerUnit || 0,
            })),
          },
        },
        include: {
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      // 2. Kurangi stok untuk setiap item
      for (const item of items) {
        await tx.product.update({
          where: { id: parseInt(item.productId) },
          data: {
            stock: { decrement: parseInt(item.quantity) },
          },
        });
      }

      return newOrder;
    });

    res.status(201).json({
      success: true,
      message: 'Pesanan berhasil dibuat',
      data: order,
    });
  } catch (error) {
    console.error('❌ Create order error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal membuat pesanan',
      error: error.message,
    });
  }
};

// =============================================
// 2. LIHAT SEMUA PESANAN (Admin)
// =============================================
export const getAllOrders = async (req: Request, res: Response) => {
  try {
    const orders = await prisma.order.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: orders,
    });
  } catch (error) {
    console.error('❌ Get all orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data pesanan',
    });
  }
};

// =============================================
// 3. LIHAT PESANAN SAYA (Consumer/Sales)
// =============================================
export const getMyOrders = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    const orders = await prisma.order.findMany({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: orders,
    });
  } catch (error) {
    console.error('❌ Get my orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data pesanan',
    });
  }
};

// =============================================
// 4. LIHAT DETAIL PESANAN BY ID
// =============================================
export const getOrderById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.user?.id;
    const userRole = req.user?.role;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    // Cek akses: Admin bisa lihat semua, yang lain hanya milik sendiri
    if (userRole !== 'admin' && order.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki akses ke pesanan ini',
      });
    }

    res.json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error('❌ Get order by ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil detail pesanan',
    });
  }
};

// =============================================
// 5. UPDATE STATUS PESANAN (Admin/Sales)
// =============================================
export const updateOrderStatus = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const { status } = req.body;
    const userId = req.user?.id;

    // Validasi status
    const validStatuses = ['draft', 'confirmed', 'shipped', 'delivered', 'cancelled'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status harus salah satu dari: ${validStatuses.join(', ')}`,
      });
    }

    // Cek order ada
    const existingOrder = await prisma.order.findUnique({
      where: { id },
    });
    if (!existingOrder) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    // Update status
    const updatedOrder = await prisma.order.update({
      where: { id },
      data: { status },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                unit: true,
              },
            },
          },
        },
      },
    });

    res.json({
      success: true,
      message: `Status pesanan berhasil diubah menjadi ${status}`,
      data: updatedOrder,
    });
  } catch (error) {
    console.error('❌ Update order status error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal mengupdate status pesanan',
    });
  }
};

// =============================================
// 6. BATAL PESANAN (Admin atau pemilik pesanan)
// =============================================
export const cancelOrder = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.user?.id;
    const userRole = req.user?.role;

    // Cek order
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan',
      });
    }

    // Cek akses: Admin bisa batalkan semua, user hanya punya sendiri
    if (userRole !== 'admin' && order.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki akses untuk membatalkan pesanan ini',
      });
    }

    // Cek status - hanya draft yang bisa dibatalkan
    if (order.status !== 'draft' && order.status !== 'confirmed') {
      return res.status(400).json({
        success: false,
        message: `Pesanan dengan status "${order.status}" tidak dapat dibatalkan`,
      });
    }

    // Batalkan: kembalikan stok
    await prisma.$transaction(async (tx) => {
      // Update status
      await tx.order.update({
        where: { id },
        data: { status: 'cancelled' },
      });

      // Kembalikan stok
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
          },
        });
      }
    });

    res.json({
      success: true,
      message: 'Pesanan berhasil dibatalkan, stok dikembalikan',
    });
  } catch (error) {
    console.error('❌ Cancel order error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal membatalkan pesanan',
    });
  }
};