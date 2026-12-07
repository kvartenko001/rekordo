import { useState, useCallback } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Sector } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/shared/ui/chart";
import { useIsMobile } from "@/shared/hooks/use-mobile";

interface PaymentData {
  method: string;
  amount: number;
  count: number;
  name: string;
}

interface InteractivePieChartProps {
  data: PaymentData[];
  colors: string[];
}

const INACTIVE_COLOR = "hsl(var(--muted))";

const renderActiveShape = (props: any) => {
  const {
    cx,
    cy,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle,
    fill,
    payload,
    percent,
  } = props;

  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius - 2}
        outerRadius={outerRadius + 8}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        style={{
          filter: "drop-shadow(0 4px 12px rgba(0, 0, 0, 0.25))",
          transition: "all 0.3s ease-out",
        }}
      />
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={outerRadius + 12}
        outerRadius={outerRadius + 16}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        opacity={0.3}
      />
      <text
        x={cx}
        y={cy - 8}
        textAnchor="middle"
        fill="hsl(var(--foreground))"
        className="text-xs sm:text-sm font-semibold"
        fontSize={12}
      >
        {payload.name}
      </text>
      <text
        x={cx}
        y={cy + 10}
        textAnchor="middle"
        fill="hsl(var(--muted-foreground))"
        className="text-xs"
        fontSize={10}
      >
        {`${(percent * 100).toFixed(1)}%`}
      </text>
    </g>
  );
};

export function InteractivePieChart({ data, colors }: InteractivePieChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const isMobile = useIsMobile();

  const onPieEnter = useCallback((_: any, index: number) => {
    setActiveIndex(index);
  }, []);

  const onPieLeave = useCallback(() => {
    setActiveIndex(null);
  }, []);

  const getCellColor = (index: number) => {
    if (activeIndex === null) {
      return colors[index % colors.length];
    }
    return index === activeIndex ? colors[index % colors.length] : INACTIVE_COLOR;
  };

  // Responsive radius values
  const innerRadius = isMobile ? 50 : 60;
  const outerRadius = isMobile ? 85 : 100;

  return (
    <ChartContainer
      config={{
        amount: {
          label: "Amount",
          color: "hsl(var(--primary))",
        },
      }}
      className="h-60 sm:h-80 mx-auto"
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx={isMobile ? "45%" : "50%"}
            cy="50%"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            paddingAngle={2}
            dataKey="amount"
            nameKey="name"
            activeIndex={activeIndex ?? undefined}
            activeShape={renderActiveShape}
            onMouseEnter={onPieEnter}
            onMouseLeave={onPieLeave}
            label={activeIndex === null && !isMobile ? ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%` : false}
            labelLine={!isMobile}
          >
            {data.map((_, index) => (
              <Cell
                key={`cell-${index}`}
                fill={getCellColor(index)}
                style={{
                  transition: "fill 0.3s ease-out, transform 0.3s ease-out",
                  cursor: "pointer",
                }}
              />
            ))}
          </Pie>
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value) => `$${Number(value).toLocaleString()}`}
              />
            }
          />
        </PieChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
