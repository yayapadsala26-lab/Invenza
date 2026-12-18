-- Top 10 selling products per month

WITH monthly_sales AS (
    SELECT
        DATE_TRUNC('month', so.order_date) AS sales_month,
        p.product_id,
        p.name AS product_name,
        SUM(soi.quantity) AS total_quantity_sold,
        SUM(soi.quantity * soi.unit_price) AS total_revenue
    FROM sales_orders so
    JOIN sales_order_items soi
        ON soi.sales_order_id = so.sales_order_id
    JOIN products p
        ON p.product_id = soi.product_id
    WHERE so.status = 'Completed'
    GROUP BY
        DATE_TRUNC('month', so.order_date),
        p.product_id,
        p.name
),
ranked_sales AS (
    SELECT *,
        RANK() OVER (
            PARTITION BY sales_month
            ORDER BY total_quantity_sold DESC
        ) AS product_rank
    FROM monthly_sales
)
SELECT *
FROM ranked_sales
WHERE product_rank <= 10
ORDER BY sales_month DESC, product_rank;